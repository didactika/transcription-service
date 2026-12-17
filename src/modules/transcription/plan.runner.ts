import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { RequestStage, RequestStatus, type ProcessQueue, type Request } from "@prisma/client";
import { PrismaService } from "../../database/prisma.service";
import { EngineClient } from "../engine/engine.client";
import WindowPlanner from "../planning/window-planner";
import { RequestLedger } from "../requests/request-ledger";
import { MediaRequests } from "./media-requests";
import { EngineOutcomes } from "./engine-outcomes";
import { RequestEndedError } from "./request-ended.error";
import SkipReasons from "./skip-reasons";
import EngineCallOptions from "../engine/engine-call-options";
import type { RequestOptions } from "../../types/requests/requests.types";
import type { TranscriptLanguageBody } from "../../types/events/event.types";
import type { RequestJobDetails } from "../../types/queue/process-details.types";
import type { ProcessOutcome, ProcessRunner } from "../../types/queue/process-queue.types";
import type { PreparedMedium } from "../../types/transcription/transcription.types";

/**
 * `TRANSCRIPTION_PLAN`: has the engine read the medium, find its speech and the
 * language of each region; then fixes the languages, cuts the speech into
 * windows between regions and queues one job per window. A medium without
 * speech goes straight to the assembly, which completes it with no segments.
 * Publishes `language_detected` once. Every write goes through the
 * {@link RequestLedger}, which tells at each step what the request is doing.
 */
@Injectable()
export class PlanRunner implements ProcessRunner {
    private readonly windowSeconds: number;

    public constructor(
        config: ConfigService,
        private readonly prisma: PrismaService,
        private readonly engine: EngineClient,
        private readonly ledger: RequestLedger,
        private readonly media: MediaRequests,
        private readonly outcomes: EngineOutcomes,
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
                : { id: process.id, result: "skipped", reason: "request_ended" };
        }

        if (request?.status === RequestStatus.AWAITING_MEDIA) {
            return { id: process.id, result: "notYet", reason: "waiting for the medium", retryAfterMs: MediaRequests.WAIT_MS };
        }

        if (!request?.mediaUrl || (request.status !== RequestStatus.QUEUED && request.status !== RequestStatus.PREPARING)) {
            return { id: process.id, result: "skipped", reason: SkipReasons.of(request?.status) };
        }

        if (!await this.ledger.startPreparing(request)) return { id: process.id, result: "skipped", reason: "request_ended" };

        const options = request.options as unknown as RequestOptions;
        let prepared: PreparedMedium;

        try {
            prepared = await this.engine.prepare(request.mediaUrl, options.languages, request.uuid, {
                onStart: async () => {
                    if (!await this.ledger.readingStarted(request.uuid, false)) throw new RequestEndedError("request_ended");
                },
            }, EngineCallOptions.of(options));
        } catch (error) {
            return await this.failed(process, { ...request, status: RequestStatus.PREPARING }, error);
        }

        return await this.commit(process, request, prepared);
    }

    /**
     * What the plan does when the engine could not prepare the medium.
     *
     * @param process - The job.
     * @param request - The request, being prepared.
     * @param error - What went wrong.
     * @returns How the job ends.
     */
    private async failed(process: ProcessQueue, request: Request, error: unknown): Promise<ProcessOutcome> {
        if (error instanceof RequestEndedError) {
            const current = await this.prisma.request.findUnique({ where: { uuid: request.uuid }, select: { status: true } });

            return { id: process.id, result: "skipped", reason: SkipReasons.of(current?.status) };
        }

        if (MediaRequests.expired(error) && await this.media.renew(request)) {
            return { id: process.id, result: "notYet", reason: "the address expired: media_requested", retryAfterMs: MediaRequests.WAIT_MS };
        }

        const verdict = await this.outcomes.judge(process, error);
        const preparing = [RequestStatus.PREPARING];

        if (verdict.action === "wait") {
            await this.ledger.note(request.uuid, preparing, { stage: RequestStage.waiting_lane, waitingFor: verdict.waitingFor });

            return verdict.outcome;
        }

        if (verdict.action === "retry") {
            await this.ledger.note(request.uuid, preparing, { stage: RequestStage.retrying, waitingFor: null });

            return verdict.outcome;
        }

        await this.ledger.fail(request.uuid, verdict.failure);

        return { id: process.id, result: "skipped", reason: "request_failed" };
    }

    private async commit(process: ProcessQueue, request: Request, prepared: PreparedMedium): Promise<ProcessOutcome> {
        const supported = new Set(prepared.languages.filter((one) => one.supported).map((one) => one.language));
        const hasSpeech = prepared.regions.some((region) => region.language !== null);

        if (hasSpeech && supported.size === 0) {
            await this.ledger.fail(request.uuid, {
                reason_code: "language_unsupported",
                message: `No model transcribes ${prepared.languages.map((one) => one.language).join(", ")}.`,
                retryable: false,
                attempts: process.attempts + 1,
            }, prepared.media_id);

            return { id: process.id, result: "skipped", reason: "request_failed" };
        }

        const windows = WindowPlanner.plan(prepared.regions, this.windowSeconds, supported);
        const languages: TranscriptLanguageBody[] = prepared.languages.map((one) => ({
            language: one.language,
            speech_seconds: one.speech_ms / 1000,
            share: one.share,
            confidence: one.confidence,
            transcribed: one.supported,
        }));

        if (!await this.ledger.prepared(request, { medium: prepared, windows, languages, main: languages[0]?.language ?? null })) {
            const current = await this.prisma.request.findUnique({ where: { uuid: request.uuid }, select: { status: true } });

            return { id: process.id, result: "skipped", reason: SkipReasons.of(current?.status) };
        }

        return { id: process.id, result: "succeeded", reason: `${windows.length} windows` };
    }
}
