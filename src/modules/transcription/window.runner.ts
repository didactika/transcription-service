import { Injectable } from "@nestjs/common";
import { RequestSource, RequestStage, RequestStatus, RequestWait, WindowStatus, type ProcessQueue, type Request } from "@prisma/client";
import { PrismaService } from "../../database/prisma.service";
import { EngineClient } from "../engine/engine.client";
import EngineCallKeys from "../engine/engine-call-keys";
import { EngineError } from "../engine/engine.error";
import { RequestLedger } from "../requests/request-ledger";
import { EngineOutcomes } from "./engine-outcomes";
import { MediaRequests } from "./media-requests";
import { RequestEndedError } from "./request-ended.error";
import SkipReasons from "./skip-reasons";
import EngineCallOptions from "../engine/engine-call-options";
import type { EngineCallHooks } from "../../types/engine/engine-error.types";
import type { EngineOptions, EngineRegion, TranscribedWindow } from "../../types/engine/engine.types";
import type { RequestOptions } from "../../types/requests/requests.types";
import type { TranscriptionWindowDetails } from "../../types/queue/process-details.types";
import type { ProcessOutcome, ProcessRunner } from "../../types/queue/process-queue.types";
import type { SpeechRegion } from "../../types/transcription/transcription.types";

/** The statuses of a request whose windows are transcribed. */
const WINDOW_STATUSES: readonly RequestStatus[] = [RequestStatus.PREPARED, RequestStatus.TRANSCRIBING];

/**
 * `TRANSCRIPTION_WINDOW`: sends the regions of one window to the engine, each
 * with its language, and keeps the timed words. Windows are independent: they
 * run in any order, on any worker. The window runs from the moment its call
 * has a slot of the engine; the first one to run moves the request to
 * `TRANSCRIBING` and publishes `transcription_started`; the last one to finish
 * moves it to `ASSEMBLING` and queues the assembly. When the engine no longer
 * has the medium, it is read again. Every write goes through the
 * {@link RequestLedger}.
 */
@Injectable()
export class WindowRunner implements ProcessRunner {
    /** The media being read again in this process, by request: the windows of one request share one read. */
    private readonly readingAgain = new Map<string, Promise<string | null>>();

    public constructor(
        private readonly prisma: PrismaService,
        private readonly engine: EngineClient,
        private readonly ledger: RequestLedger,
        private readonly media: MediaRequests,
        private readonly outcomes: EngineOutcomes,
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

        if (!request || !WINDOW_STATUSES.includes(request.status) || !request.mediaId) return { id: process.id, result: "skipped", reason: SkipReasons.of(request?.status) };
        if (!window) return { id: process.id, result: "skipped", reason: "window_gone" };
        if (window.status === WindowStatus.DONE) return { id: process.id, result: "succeeded", reason: "already done" };

        const regions: EngineRegion[] = (window.regions as unknown as SpeechRegion[])
            .filter((region): region is SpeechRegion & { language: string } => region.language !== null)
            .map((region) => ({ start_ms: region.start_ms, end_ms: region.end_ms, language: region.language }));
        const started = Date.now();
        const hooks: EngineCallHooks = {
            onStart: async () => {
                if (!await this.ledger.windowStarted(request.uuid, index)) throw new RequestEndedError("request_ended");
            },
        };
        let result: TranscribedWindow | null;

        try {
            result = await this.transcribe(request, regions, EngineCallKeys.transcribe(request.uuid, index), hooks);
        } catch (error) {
            return await this.failed(process, request, index, error);
        }

        if (!result) {
            await this.ledger.windowStopped(request.uuid, index, { stage: null, waitingFor: RequestWait.requester });

            return { id: process.id, result: "notYet", reason: "waiting for the medium", retryAfterMs: MediaRequests.WAIT_MS };
        }

        await this.ledger.windowDone(request, index, result, Date.now() - started);

        return { id: process.id, result: "succeeded", reason: `${result.words.length} words` };
    }

    /**
     * What the window does when the engine could not transcribe it.
     *
     * @param process - The job.
     * @param request - The request.
     * @param index - The window.
     * @param error - What went wrong.
     * @returns How the job ends.
     */
    private async failed(process: ProcessQueue, request: Request, index: number, error: unknown): Promise<ProcessOutcome> {
        if (error instanceof RequestEndedError) {
            const current = await this.prisma.request.findUnique({ where: { uuid: request.uuid }, select: { status: true } });

            return { id: process.id, result: "skipped", reason: SkipReasons.of(current?.status) };
        }

        if (MediaRequests.expired(error) && await this.media.renew(request)) {
            await this.ledger.windowStopped(request.uuid, index, { stage: null, waitingFor: RequestWait.requester });

            return { id: process.id, result: "notYet", reason: "the address expired: media_requested", retryAfterMs: MediaRequests.WAIT_MS };
        }

        const verdict = await this.outcomes.judge(process, error);

        if (verdict.action === "wait") {
            await this.ledger.windowStopped(request.uuid, index, { stage: null, waitingFor: verdict.waitingFor });

            return verdict.outcome;
        }

        if (verdict.action === "retry") {
            await this.ledger.windowStopped(request.uuid, index, { stage: RequestStage.retrying, waitingFor: null });

            return verdict.outcome;
        }

        await this.ledger.fail(request.uuid, verdict.failure);

        return { id: process.id, result: "skipped", reason: "request_failed" };
    }

    /**
     * Transcribes the regions, reading the medium again when the engine lost it.
     *
     * @param request - The request.
     * @param regions - The regions of the window.
     * @param callKey - The key of the call.
     * @param hooks - What the job does once the call has its slot.
     * @returns The window, or null when the medium must be read again and its
     *          new address has not come yet.
     */
    private async transcribe(request: Request, regions: readonly EngineRegion[], callKey: string, hooks: EngineCallHooks): Promise<TranscribedWindow | null> {
        const options = WindowRunner.optionsOf(request);

        try {
            return await this.engine.transcribe(request.mediaId!, regions, callKey, hooks, options);
        } catch (error) {
            if (!(error instanceof EngineError) || error.kind !== "gone") throw error;

            const mediaId = await this.readAgain(request);

            return mediaId ? await this.engine.transcribe(mediaId, regions, callKey, hooks, options) : null;
        }
    }

    /**
     * The options of a request that its calls to the engine carry.
     *
     * @param request - The request.
     * @returns The options.
     */
    private static optionsOf(request: Request): EngineOptions {
        return EngineCallOptions.of(request.options as unknown as RequestOptions);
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
     * @throws RequestEndedError when the request ended meanwhile.
     */
    private async prepareAgain(request: Request): Promise<string | null> {
        if (!request.mediaUrl && request.source === RequestSource.order) return null;
        if (!request.mediaUrl) throw new EngineError("rejected", "media_unreachable", "The request no longer has the address of its medium", false);

        const prepared = await this.engine.prepare(request.mediaUrl, request.language ? [request.language] : [], request.uuid, {
            onStart: async () => {
                if (!await this.ledger.readingStarted(request.uuid, true)) throw new RequestEndedError("request_ended");
            },
        }, WindowRunner.optionsOf(request));
        const mediaId = await this.ledger.replaceMedium(request, prepared.media_id);

        if (!mediaId) throw new RequestEndedError("request_ended");

        return mediaId;
    }
}
