import { Injectable } from "@nestjs/common";
import { ProcessType, RequestSource, RequestStatus, WindowStatus, type Prisma, type ProcessQueue, type Request } from "@prisma/client";
import { PrismaService } from "../../database/prisma.service";
import { activeClient, runTransaction } from "../../database/transaction-context";
import { EngineClient } from "../engine/engine.client";
import type { EngineRegion, TranscribedWindow } from "../../types/engine/engine.types";
import EngineCallKeys from "../engine/engine-call-keys";
import { EngineError } from "../engine/engine.error";
import { EventOutbox } from "../events/event-outbox";
import { ProcessQueueService } from "../queue/process-queue.service";
import { RequestLedger } from "../requests/request-ledger";
import QueuePriority from "../requests/queue-priority";
import EngineOutcomes from "./engine-outcomes";
import { MediaRequests } from "./media-requests";
import type { TranscriptionWindowDetails } from "../../types/queue/process-details.types";
import type { ProcessOutcome, ProcessRunner } from "../../types/queue/process-queue.types";
import type { SpeechRegion } from "../../types/transcription/transcription.types";

/**
 * `TRANSCRIPTION_WINDOW`: sends the regions of one window to the engine, each
 * with its language, and keeps the timed words. Windows are independent: they
 * run in any order, on any worker. The first one to start publishes
 * `transcription_started`; the last one to finish queues the assembly. When
 * the engine no longer has the medium, it is prepared again.
 */
@Injectable()
export class WindowRunner implements ProcessRunner {
    /** The media being read again in this process, by request: the windows of one request share one read. */
    private readonly readingAgain = new Map<string, Promise<string | null>>();

    public constructor(
        private readonly prisma: PrismaService,
        private readonly engine: EngineClient,
        private readonly ledger: RequestLedger,
        private readonly outbox: EventOutbox,
        private readonly queue: ProcessQueueService,
        private readonly media: MediaRequests,
    ) {}

    /**
     * Runs the job.
     *
     * @param process - The job.
     * @returns How it went.
     */
    public async run(process: ProcessQueue): Promise<ProcessOutcome> {
        const { requestUuid, index } = process.details as unknown as TranscriptionWindowDetails;
        const [request, window] = await Promise.all([
            this.prisma.request.findUnique({ where: { uuid: requestUuid } }),
            this.prisma.mediaWindow.findUnique({ where: { requestUuid_index: { requestUuid, index } } }),
        ]);

        if (!request || request.status !== RequestStatus.TRANSCRIBING || !request.mediaId) {
            return { id: process.id, result: "skipped", reason: `the request is ${request?.status.toLowerCase() ?? "gone"}` };
        }

        if (!window) return { id: process.id, result: "skipped", reason: "the window no longer exists" };
        if (window.status === WindowStatus.DONE) return { id: process.id, result: "succeeded", reason: "already done" };

        await this.markStarted(request);

        const regions: EngineRegion[] = (window.regions as unknown as SpeechRegion[])
            .filter((region): region is SpeechRegion & { language: string } => region.language !== null)
            .map((region) => ({ start_ms: region.start_ms, end_ms: region.end_ms, language: region.language }));
        const started = Date.now();
        let result: TranscribedWindow | null;

        try {
            result = await this.transcribe(request, regions, EngineCallKeys.transcribe(request.uuid, index));
        } catch (error) {
            if (MediaRequests.expired(error) && await this.media.renew(request)) {
                return { id: process.id, result: "notYet", reason: "the address expired: media_requested", retryAfterMs: MediaRequests.WAIT_MS };
            }

            const verdict = EngineOutcomes.judge(process, error);

            if (verdict.action !== "fail") return verdict.outcome;

            await this.ledger.fail(request.uuid, { reason_code: verdict.code, message: verdict.message, retryable: verdict.retryable, attempts: process.attempts + 1 });

            return { id: process.id, result: "skipped", reason: `the request failed: ${verdict.code}` };
        }

        if (!result) return { id: process.id, result: "notYet", reason: "waiting for the medium", retryAfterMs: MediaRequests.WAIT_MS };

        await this.save(request, index, result, Date.now() - started);

        return { id: process.id, result: "succeeded", reason: `${result.words.length} words` };
    }

    /**
     * Transcribes the regions, reading the medium again when the engine lost it.
     *
     * @param request - The request.
     * @param regions - The regions of the window.
     * @param callKey - The key of the call.
     * @returns The window, or null when the medium must be read again and its
     *          new address has not come yet.
     */
    private async transcribe(request: Request, regions: readonly EngineRegion[], callKey: string): Promise<TranscribedWindow | null> {
        try {
            return await this.engine.transcribe(request.mediaId!, regions, callKey);
        } catch (error) {
            if (!(error instanceof EngineError) || error.kind !== "gone") throw error;

            const mediaId = await this.readAgain(request);

            return mediaId ? await this.engine.transcribe(mediaId, regions, callKey) : null;
        }
    }

    /**
     * Reads a lost medium again once for all the windows of its request: the
     * first one reads it, the others wait for that read, and a window that
     * finds the medium already read again, by another window that has
     * finished, uses that read instead of downloading the same medium again.
     *
     * @param request - The request.
     * @returns The identifier of the medium to use, or null when an order
     *          waits for a new address.
     */
    private async readAgain(request: Request): Promise<string | null> {
        const running = this.readingAgain.get(request.uuid);

        if (running) return await running;

        const reading = this.readUnlessReadAlready(request).finally(() => this.readingAgain.delete(request.uuid));

        this.readingAgain.set(request.uuid, reading);

        return await reading;
    }

    /**
     * Uses the medium another window already read again, or reads it.
     *
     * @param request - The request, as this window read it.
     * @returns The identifier of the medium to use, or null when an order
     *          waits for a new address.
     */
    private async readUnlessReadAlready(request: Request): Promise<string | null> {
        const current = await this.prisma.request.findUnique({ where: { uuid: request.uuid }, select: { mediaId: true } });

        if (current?.mediaId && current.mediaId !== request.mediaId) return current.mediaId;

        return await this.prepareAgain(request);
    }

    /**
     * Has the engine read the medium again after it lost it, and keeps the new
     * identifier unless another window already did the same.
     *
     * @param request - The request.
     * @returns The identifier of the medium to use, or null when an order
     *          waits for a new address.
     */
    private async prepareAgain(request: Request): Promise<string | null> {
        if (!request.mediaUrl && request.source === RequestSource.order) return null;
        if (!request.mediaUrl) throw new EngineError("rejected", "media_unreachable", "The request no longer has the address of its medium", false);

        const prepared = await this.engine.prepare(request.mediaUrl, request.language ? [request.language] : [], request.uuid);
        const { count } = await this.prisma.request.updateMany({ where: { uuid: request.uuid, mediaId: request.mediaId }, data: { mediaId: prepared.media_id } });

        if (count === 1) return prepared.media_id;

        await this.queue.enqueue(ProcessType.MEDIA_RELEASE, { mediaId: prepared.media_id });

        const current = await this.prisma.request.findUniqueOrThrow({ where: { uuid: request.uuid } });

        return current.mediaId ?? prepared.media_id;
    }

    private async markStarted(request: Request): Promise<void> {
        if (request.startedAt) return;

        await runTransaction(async () => {
            const { count } = await activeClient().request.updateMany({ where: { uuid: request.uuid, startedAt: null }, data: { startedAt: new Date() } });

            if (count === 0) return;

            await this.outbox.record([{
                name: "transcription_started",
                body: {
                    request: RequestLedger.referenceOf(request),
                    transcription: {
                        duration_seconds: (request.durationMs ?? 0) / 1000,
                        speech_seconds: (request.speechMs ?? 0) / 1000,
                        windows_total: request.windowsTotal,
                    },
                },
            }]);
        });
    }

    private async save(request: Request, index: number, result: TranscribedWindow, computeMs: number): Promise<void> {
        await runTransaction(async () => {
            const { count } = await activeClient().mediaWindow.updateMany({
                where: { requestUuid: request.uuid, index, status: WindowStatus.PENDING },
                data: {
                    status: WindowStatus.DONE,
                    words: result.words as unknown as Prisma.InputJsonValue,
                    models: result.models as unknown as Prisma.InputJsonValue,
                    computeMs,
                    doneAt: new Date(),
                },
            });

            if (count === 0) return;

            const updated = await activeClient().request.update({ where: { uuid: request.uuid }, data: { windowsDone: { increment: 1 } } });

            if (updated.windowsDone >= updated.windowsTotal && updated.status === RequestStatus.TRANSCRIBING) {
                await this.queue.enqueue(ProcessType.TRANSCRIPTION_ASSEMBLY, { requestUuid: request.uuid }, { priority: QueuePriority.of(request) });
            }
        });
    }
}
