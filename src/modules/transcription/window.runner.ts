import { Injectable } from "@nestjs/common";
import { ProcessType, RequestStatus, WindowStatus, type Prisma, type ProcessQueue, type Request } from "@prisma/client";
import { PrismaService } from "../../database/prisma.service";
import { activeClient, runTransaction } from "../../database/transaction-context";
import { EngineClient } from "../engine/engine.client";
import type { EngineRegion, TranscribedWindow } from "../../types/engine/engine.types";
import EngineCallKeys from "../engine/engine-call-keys";
import { EngineError } from "../engine/engine.error";
import { EventOutbox } from "../events/event-outbox";
import { ProcessQueueService } from "../queue/process-queue.service";
import { RequestLedger } from "../requests/request-ledger";
import { QUEUE_PRIORITY } from "../requests/requests.service";
import EngineOutcomes from "./engine-outcomes";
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
    public constructor(
        private readonly prisma: PrismaService,
        private readonly engine: EngineClient,
        private readonly ledger: RequestLedger,
        private readonly outbox: EventOutbox,
        private readonly queue: ProcessQueueService,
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
        let result: TranscribedWindow;

        try {
            result = await this.transcribe(request, regions, EngineCallKeys.transcribe(request.uuid, index));
        } catch (error) {
            const verdict = EngineOutcomes.judge(process, error);

            if (verdict.action !== "fail") return verdict.outcome;

            await this.ledger.fail(request.uuid, { reason_code: verdict.code, message: verdict.message, retryable: verdict.retryable, attempts: process.attempts + 1 });

            return { id: process.id, result: "skipped", reason: `the request failed: ${verdict.code}` };
        }

        await this.save(request, index, result, Date.now() - started);

        return { id: process.id, result: "succeeded", reason: `${result.words.length} words` };
    }

    private async transcribe(request: Request, regions: readonly EngineRegion[], callKey: string): Promise<TranscribedWindow> {
        try {
            return await this.engine.transcribe(request.mediaId!, regions, callKey);
        } catch (error) {
            if (!(error instanceof EngineError) || error.kind !== "gone") throw error;

            return await this.engine.transcribe(await this.prepareAgain(request), regions, callKey);
        }
    }

    /**
     * Has the engine read the medium again after it lost it, and keeps the new
     * identifier unless another window already did the same.
     *
     * @param request - The request.
     * @returns The identifier of the medium to use.
     */
    private async prepareAgain(request: Request): Promise<string> {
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
                await this.queue.enqueue(ProcessType.TRANSCRIPTION_ASSEMBLY, { requestUuid: request.uuid }, { priority: QUEUE_PRIORITY[request.priority] });
            }
        });
    }
}
