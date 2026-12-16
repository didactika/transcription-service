import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { ProcessType, RequestStatus, WindowStatus, type Prisma, type ProcessQueue } from "@prisma/client";
import { PrismaService } from "../../database/prisma.service";
import { activeClient, runTransaction } from "../../database/transaction-context";
import SegmentBuilder from "../assembly/segment-builder";
import TranscriptParts from "../assembly/transcript-parts";
import { EventOutbox } from "../events/event-outbox";
import { ProcessQueueService } from "../queue/process-queue.service";
import { RequestLedger } from "../requests/request-ledger";
import SkipReasons from "./skip-reasons";
import type { RequestOptions } from "../../types/requests/requests.types";
import type { ServiceEvent, TranscriptLanguageBody, TranscriptPartBody } from "../../types/events/event.types";
import type { RequestJobDetails } from "../../types/queue/process-details.types";
import type { ProcessOutcome, ProcessRunner } from "../../types/queue/process-queue.types";
import type { ReviewRange, TimedWord } from "../../types/transcription/transcription.types";

/**
 * `TRANSCRIPTION_ASSEMBLY`: once every window is done, joins the words, forms
 * the segments without mixing two languages in any of them, keeps the result
 * with its fingerprint and the stretches the engine left out for review, completes the request, asks the engine to release the
 * medium and publishes `transcription_completed`, in as many ordered parts as
 * `EVENT_MAX_BYTES` needs. A result that cannot be cut into events that fit
 * fails its request once, with `event_too_large`: trying again would give the
 * same result.
 */
@Injectable()
export class AssemblyRunner implements ProcessRunner {
    private readonly maxChars: number;

    private readonly maxSeconds: number;

    private readonly retentionHours: number;

    private readonly eventMaxBytes: number;

    public constructor(
        config: ConfigService,
        private readonly prisma: PrismaService,
        private readonly ledger: RequestLedger,
        private readonly outbox: EventOutbox,
        private readonly queue: ProcessQueueService,
    ) {
        this.maxChars = config.getOrThrow<number>("SEGMENT_MAX_CHARS");
        this.maxSeconds = config.getOrThrow<number>("SEGMENT_MAX_SECONDS");
        this.retentionHours = config.getOrThrow<number>("RESULT_RETENTION_HOURS");
        this.eventMaxBytes = config.getOrThrow<number>("EVENT_MAX_BYTES");
    }

    /**
     * Runs the job.
     *
     * @param process - The job.
     * @returns How it went.
     */
    public async run(process: ProcessQueue): Promise<ProcessOutcome> {
        const { requestUuid } = process.details as unknown as RequestJobDetails;
        const request = await this.prisma.request.findUnique({ where: { uuid: requestUuid } });

        if (!request || (request.status !== RequestStatus.TRANSCRIBING && request.status !== RequestStatus.ASSEMBLING)) {
            return { id: process.id, result: "skipped", reason: SkipReasons.of(request?.status) };
        }

        const windows = await this.prisma.mediaWindow.findMany({ where: { requestUuid }, orderBy: { index: "asc" } });

        if (windows.some((window) => window.status !== WindowStatus.DONE)) {
            return { id: process.id, result: "notYet", reason: "some windows are not done yet" };
        }

        if (request.status === RequestStatus.TRANSCRIBING) await this.ledger.move(request.uuid, [RequestStatus.TRANSCRIBING], RequestStatus.ASSEMBLING);

        const options = request.options as unknown as RequestOptions;
        const words = windows.flatMap((window) => (window.words ?? []) as unknown as TimedWord[]).sort((one, other) => one.start_ms - other.start_ms || one.end_ms - other.end_ms);
        const segments = SegmentBuilder.build(words, {
            max_chars: options.segmentation.max_chars ?? this.maxChars,
            max_seconds: options.segmentation.max_seconds ?? this.maxSeconds,
        }, request.language);
        const review = windows.flatMap((window) => window.review as unknown as ReviewRange[]).sort((one, other) => one.start_ms - other.start_ms || one.end_ms - other.end_ms);
        const models = Object.assign({}, ...windows.map((window) => (window.models ?? {}) as Record<string, string>)) as Record<string, string>;
        const computeMs = windows.reduce((sum, window) => sum + (window.computeMs ?? 0), 0);
        const fingerprint = TranscriptParts.fingerprint(segments);
        const languages = (request.languages ?? []) as unknown as TranscriptLanguageBody[];
        const durationMs = Date.now() - (request.startedAt ?? request.createdAt).getTime();
        const model = (request.language ? models[request.language] : undefined) ?? Object.values(models)[0] ?? null;
        const envelope = { request: RequestLedger.referenceOf(request), metrics: { duration_ms: durationMs, model } };
        let parts: TranscriptPartBody[];

        try {
            parts = TranscriptParts.split({ language: request.language, languages, duration_seconds: (request.durationMs ?? 0) / 1000, review }, segments, envelope, this.eventMaxBytes);
        } catch (error) {
            await this.ledger.fail(request.uuid, {
                reason_code: "event_too_large",
                message: `The result does not fit in events of EVENT_MAX_BYTES (${this.eventMaxBytes} bytes): ${error instanceof Error ? error.message : String(error)}`,
                retryable: false,
                attempts: process.attempts + 1,
            });

            return { id: process.id, result: "skipped", reason: "request_failed" };
        }

        const completed = await runTransaction(async () => {
            const moved = await this.ledger.move(request.uuid, [RequestStatus.ASSEMBLING], RequestStatus.COMPLETED, {
                mediaUrl: null,
                finishedAt: new Date(),
            });

            if (!moved) return null;

            await activeClient().transcript.create({
                data: {
                    requestUuid: request.uuid,
                    language: request.language,
                    languages: languages as unknown as Prisma.InputJsonValue,
                    durationMs: request.durationMs ?? 0,
                    segments: segments as unknown as Prisma.InputJsonValue,
                    ...(options.word_timestamps ? { words: words as unknown as Prisma.InputJsonValue } : {}),
                    segmentCount: segments.length,
                    sha256: fingerprint.sha256,
                    bytes: fingerprint.bytes,
                    review: review as unknown as Prisma.InputJsonValue,
                    models: models as Prisma.InputJsonValue,
                    computeMs,
                    expiresAt: new Date(Date.now() + this.retentionHours * 3_600_000),
                },
            });
            await activeClient().mediaWindow.deleteMany({ where: { requestUuid: request.uuid } });

            if (request.mediaId) await this.queue.enqueue(ProcessType.MEDIA_RELEASE, { mediaId: request.mediaId });

            const events: ServiceEvent[] = parts.map((transcript) => ({ name: "transcription_completed", body: { ...envelope, transcript } }));

            await this.outbox.record(events);

            return moved;
        });

        if (!completed) {
            const current = await this.prisma.request.findUnique({ where: { uuid: request.uuid }, select: { status: true } });

            return { id: process.id, result: "skipped", reason: SkipReasons.of(current?.status) };
        }

        return { id: process.id, result: "succeeded", reason: `${segments.length} segments in ${parts.length} parts` };
    }
}
