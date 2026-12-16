import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { ProcessStatus, ProcessType, RequestStatus } from "@prisma/client";
import { PrismaService } from "../../database/prisma.service";
import { EngineClient } from "./engine.client";
import type { SchedulingLimits, SchedulingView } from "../../types/engine/engine-scheduling.types";

/** The statuses counted for the view of the scheduling. */
const COUNTED: readonly RequestStatus[] = [RequestStatus.QUEUED, RequestStatus.AWAITING_MEDIA, RequestStatus.PREPARING, RequestStatus.PREPARED, RequestStatus.TRANSCRIBING];

/**
 * How the work is shared over the slots of the engine, from the slots the
 * engine says it has, so that the numbers follow it when it changes:
 *
 * - Windows per request (`WORKER_WINDOWS_PER_REQUEST`): 0 shares the slots
 *   fairly between the requests that have windows waiting or running, the
 *   extra slots going to the first by priority; a number caps every request.
 * - Prepared reserve (`WORKER_PREPARED_RESERVE`): how many requests are kept
 *   being asked for their medium, prepared or prepared and waiting for a slot,
 *   so that a slot that frees never waits for a download, and no more, to
 *   bound the cache of the engine and the read grants open. 0: the slots.
 * - Pipeline (`WORKER_PIPELINE_REQUESTS`): the requests let in at most, those
 *   being transcribed and the reserve. 0: the slots plus the reserve.
 */
@Injectable()
export class EngineScheduling {
    public constructor(
        private readonly config: ConfigService,
        private readonly engine: EngineClient,
        private readonly prisma: PrismaService,
    ) {}

    /**
     * The limits now.
     *
     * @returns The slots, windows per request, reserve and pipeline.
     */
    public limits(): SchedulingLimits {
        const slots = Math.max(1, this.engine.slots);
        const perRequest = this.config.getOrThrow<number>("WORKER_WINDOWS_PER_REQUEST");
        const preparedReserve = this.config.getOrThrow<number>("WORKER_PREPARED_RESERVE") || slots;
        const pipelineRequests = this.config.getOrThrow<number>("WORKER_PIPELINE_REQUESTS") || slots + preparedReserve;

        return { slots, windowsPerRequest: perRequest > 0 ? perRequest : null, preparedReserve, pipelineRequests };
    }

    /**
     * The limits and how many requests are at each step now.
     *
     * @returns The view.
     */
    public async view(): Promise<SchedulingView> {
        const limits = this.limits();
        const [byStatus, running] = await Promise.all([
            this.prisma.request.groupBy({ by: ["status"], where: { status: { in: [...COUNTED] } }, _count: { _all: true } }),
            this.prisma.processQueue.count({ where: { type: ProcessType.TRANSCRIPTION_WINDOW, status: ProcessStatus.PROCESSING } }),
        ]);
        const of = (status: RequestStatus): number => byStatus.find((row) => row.status === status)?._count._all ?? 0;

        return {
            slots: limits.slots,
            windows_per_request: limits.windowsPerRequest,
            prepared_reserve: limits.preparedReserve,
            pipeline_requests: limits.pipelineRequests,
            now: {
                queued: of(RequestStatus.QUEUED),
                awaiting_media: of(RequestStatus.AWAITING_MEDIA),
                preparing: of(RequestStatus.PREPARING),
                prepared: of(RequestStatus.PREPARED),
                transcribing: of(RequestStatus.TRANSCRIBING),
                windows_running: running,
            },
        };
    }
}
