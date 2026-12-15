import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { ProcessType, RequestStatus, type Prisma, type ProcessQueue, type Request } from "@prisma/client";
import { PrismaService } from "../../database/prisma.service";
import { activeClient, runTransaction } from "../../database/transaction-context";
import { EngineClient } from "../engine/engine.client";
import { EventOutbox } from "../events/event-outbox";
import WindowPlanner from "../planning/window-planner";
import { ProcessQueueService } from "../queue/process-queue.service";
import { RequestLedger } from "../requests/request-ledger";
import QueuePriority from "../requests/queue-priority";
import { MediaRequests } from "./media-requests";
import EngineOutcomes from "./engine-outcomes";
import type { RequestOptions } from "../../types/requests/requests.types";
import type { DetectedLanguageBody, TranscriptLanguageBody } from "../../types/events/event.types";
import type { RequestJobDetails } from "../../types/queue/process-details.types";
import type { ProcessOutcome, ProcessRunner } from "../../types/queue/process-queue.types";
import type { PreparedMedium } from "../../types/transcription/transcription.types";

/**
 * `TRANSCRIPTION_PLAN`: has the engine read the medium, find its speech and the
 * language of each region; then fixes the languages, cuts the speech into
 * windows between regions and queues one job per window. A medium without
 * speech goes straight to the assembly, which completes it with no segments.
 * Publishes `language_detected` once.
 */
@Injectable()
export class PlanRunner implements ProcessRunner {
    private readonly windowSeconds: number;

    public constructor(
        config: ConfigService,
        private readonly prisma: PrismaService,
        private readonly engine: EngineClient,
        private readonly ledger: RequestLedger,
        private readonly outbox: EventOutbox,
        private readonly queue: ProcessQueueService,
        private readonly media: MediaRequests,
    ) {
        this.windowSeconds = config.getOrThrow<number>("WINDOW_SECONDS");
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

        if (request?.status === RequestStatus.QUEUED && !request.mediaUrl) {
            return await this.media.ask(request)
                ? { id: process.id, result: "notYet", reason: "the medium was asked for: media_requested", retryAfterMs: MediaRequests.WAIT_MS }
                : { id: process.id, result: "skipped", reason: "the request is no longer queued" };
        }

        if (request?.status === RequestStatus.AWAITING_MEDIA) {
            return { id: process.id, result: "notYet", reason: "waiting for the medium", retryAfterMs: MediaRequests.WAIT_MS };
        }

        if (!request || !request.mediaUrl) return { id: process.id, result: "skipped", reason: "the request no longer exists or is closed" };
        if (request.status !== RequestStatus.QUEUED && request.status !== RequestStatus.PLANNING) {
            return { id: process.id, result: "skipped", reason: `the request is ${request.status.toLowerCase()}` };
        }

        if (request.status === RequestStatus.QUEUED) await this.ledger.move(request.uuid, [RequestStatus.QUEUED], RequestStatus.PLANNING);

        const options = request.options as unknown as RequestOptions;
        let prepared: PreparedMedium;

        try {
            prepared = await this.engine.prepare(request.mediaUrl, options.languages, request.uuid);
        } catch (error) {
            if (MediaRequests.expired(error) && await this.media.renew({ ...request, status: RequestStatus.PLANNING })) {
                return { id: process.id, result: "notYet", reason: "the address expired: media_requested", retryAfterMs: MediaRequests.WAIT_MS };
            }

            const verdict = EngineOutcomes.judge(process, error);

            if (verdict.action !== "fail") return verdict.outcome;

            await this.ledger.fail(request.uuid, { reason_code: verdict.code, message: verdict.message, retryable: verdict.retryable, attempts: process.attempts + 1 });

            return { id: process.id, result: "skipped", reason: `the request failed: ${verdict.code}` };
        }

        return await this.commit(process, request, prepared);
    }

    private async commit(process: ProcessQueue, request: Request, prepared: PreparedMedium): Promise<ProcessOutcome> {
        const supported = new Set(prepared.languages.filter((one) => one.supported).map((one) => one.language));
        const hasSpeech = prepared.regions.some((region) => region.language !== null);

        if (hasSpeech && supported.size === 0) {
            await runTransaction(async () => {
                await activeClient().request.update({ where: { uuid: request.uuid }, data: { mediaId: prepared.media_id } });
                await this.ledger.fail(request.uuid, {
                    reason_code: "language_unsupported",
                    message: `No model transcribes ${prepared.languages.map((one) => one.language).join(", ")}.`,
                    retryable: false,
                    attempts: process.attempts + 1,
                });
            });

            return { id: process.id, result: "skipped", reason: "the request failed: language_unsupported" };
        }

        const windows = WindowPlanner.plan(prepared.regions, this.windowSeconds, supported);
        const languages: TranscriptLanguageBody[] = prepared.languages.map((one) => ({
            language: one.language,
            speech_seconds: one.speech_ms / 1000,
            share: one.share,
            confidence: one.confidence,
            transcribed: one.supported,
        }));
        const main = languages[0]?.language ?? null;
        const priority = QueuePriority.of(request);

        const planned = await runTransaction(async () => {
            const moved = await this.ledger.move(request.uuid, [RequestStatus.PLANNING], RequestStatus.TRANSCRIBING, {
                mediaId: prepared.media_id,
                durationMs: prepared.duration_ms,
                speechMs: prepared.speech_ms,
                language: main,
                languages: languages as unknown as Prisma.InputJsonValue,
                windowsTotal: windows.length,
                windowsDone: 0,
            });

            if (!moved) return false;

            await activeClient().mediaWindow.createMany({
                data: windows.map((window) => ({
                    requestUuid: request.uuid,
                    index: window.index,
                    startMs: window.start_ms,
                    endMs: window.end_ms,
                    regions: window.regions as unknown as Prisma.InputJsonValue,
                })),
            });

            if (windows.length > 0) {
                await this.queue.enqueueMany(ProcessType.TRANSCRIPTION_WINDOW, windows.map((window) => ({ requestUuid: request.uuid, index: window.index })), { priority });
            } else {
                await this.queue.enqueue(ProcessType.TRANSCRIPTION_ASSEMBLY, { requestUuid: request.uuid }, { priority });
            }

            if (main) {
                const detected: DetectedLanguageBody[] = languages.map(({ transcribed: _transcribed, ...rest }) => rest);

                await this.outbox.record([{ name: "language_detected", body: { request: RequestLedger.referenceOf(request), language: main, languages: detected } }]);
            }

            return true;
        });

        if (!planned) {
            await this.queue.enqueue(ProcessType.MEDIA_RELEASE, { mediaId: prepared.media_id });

            return { id: process.id, result: "skipped", reason: "the request was canceled while it was planned" };
        }

        return { id: process.id, result: "succeeded", reason: `${windows.length} windows` };
    }
}
