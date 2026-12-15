import { Injectable } from "@nestjs/common";
import { EngineCallStatus, Prisma, ProcessType, RequestStatus, type Request } from "@prisma/client";
import { activeClient, runTransaction } from "../../database/transaction-context";
import EngineCallKeys from "../engine/engine-call-keys";
import { EventOutbox } from "../events/event-outbox";
import { ProcessQueueService } from "../queue/process-queue.service";
import type { FailureBody, RequestReferenceBody } from "../../types/events/event.types";

/** The statuses of a request that is still being worked on. */
export const ACTIVE_STATUSES: readonly RequestStatus[] = [
    RequestStatus.QUEUED,
    RequestStatus.AWAITING_MEDIA,
    RequestStatus.PLANNING,
    RequestStatus.TRANSCRIBING,
    RequestStatus.ASSEMBLING,
];

/**
 * The only place that moves a request from one status to another. Every move
 * is conditional on the status the caller saw, appends a step to the history
 * of the request and runs in the transaction of the caller, so that a status,
 * the events it publishes and the jobs it queues are written together or not
 * at all.
 */
@Injectable()
export class RequestLedger {
    public constructor(
        private readonly outbox: EventOutbox,
        private readonly queue: ProcessQueueService,
    ) {}

    /**
     * What an event says of a request.
     *
     * @param request - The request.
     * @returns Its `uuid` and, when it has one, its `reference`.
     */
    public static referenceOf(request: Pick<Request, "uuid" | "reference">): RequestReferenceBody {
        return { uuid: request.uuid, ...(request.reference ? { reference: request.reference } : {}) };
    }

    /**
     * Moves a request to a status, only if it is in one of the statuses given.
     *
     * @param uuid - The request.
     * @param from - The statuses it may be in.
     * @param to - The status it moves to.
     * @param data - Other columns to write with the move.
     * @param reason - Why, kept in the history.
     * @returns The request after the move, or `null` when it was not in any of `from`.
     */
    public async move(uuid: string, from: readonly RequestStatus[], to: RequestStatus, data: Prisma.RequestUpdateInput = {}, reason?: string): Promise<Request | null> {
        return await runTransaction(async () => {
            const step = { status: to.toLowerCase(), ...(reason ? { reason } : {}) };
            // Raw SQL so that the step is appended to the history in the same statement that checks the status; Prisma cannot append to a JSON array.
            const moved = await activeClient().$executeRaw(Prisma.sql`
                UPDATE "transcription"."request"
                SET "status" = ${to}::"transcription"."RequestStatus",
                    "history" = "history" || jsonb_build_array(${JSON.stringify(step)}::jsonb || jsonb_build_object('at', to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))),
                    "updated_at" = now()
                WHERE "uuid" = ${uuid}::uuid
                  AND "status" IN (${Prisma.join(from.map((status) => Prisma.sql`${status}::"transcription"."RequestStatus"`))})`);

            if (moved === 0) return null;

            return await activeClient().request.update({ where: { uuid }, data });
        });
    }

    /**
     * Fails a request that is still being worked on: forgets the address of the
     * medium and the windows, asks the engine to release the medium and
     * publishes `transcription_failed`.
     *
     * @param uuid - The request.
     * @param failure - Why, as the event tells it.
     * @returns Whether the request was still being worked on.
     */
    public async fail(uuid: string, failure: FailureBody): Promise<boolean> {
        return await runTransaction(async () => {
            const failed = await this.move(uuid, ACTIVE_STATUSES, RequestStatus.FAILED, {
                failure: failure as unknown as Prisma.InputJsonValue,
                mediaUrl: null,
                finishedAt: new Date(),
            }, failure.reason_code);

            if (!failed) return false;

            await this.forgetWork(failed);
            await this.outbox.record([{ name: "transcription_failed", body: { request: RequestLedger.referenceOf(failed), failure } }]);

            return true;
        });
    }

    /**
     * Cancels a request whatever its status, and erases what is left of it: the
     * address of the medium, the windows and the result. A request already
     * canceled stays as it is.
     *
     * @param uuid - The request.
     * @returns The request after the cancellation, or `null` when it was already canceled.
     */
    public async cancel(uuid: string): Promise<Request | null> {
        return await runTransaction(async () => {
            const canceled = await this.move(uuid, [...ACTIVE_STATUSES, RequestStatus.COMPLETED, RequestStatus.FAILED], RequestStatus.CANCELED, {
                mediaUrl: null,
                finishedAt: new Date(),
            }, "canceled");

            if (!canceled) return null;

            await this.forgetWork(canceled);
            await activeClient().transcript.deleteMany({ where: { requestUuid: uuid } });
            await this.outbox.record([{ name: "transcription_canceled", body: { request: RequestLedger.referenceOf(canceled) } }]);

            return canceled;
        });
    }

    /**
     * Deletes the windows of a request and queues the release of its medium.
     * Its calls to the engine still being retried turn `failed`: nothing will
     * call them again.
     *
     * @param request - The request.
     */
    public async forgetWork(request: Request): Promise<void> {
        await activeClient().engineCall.updateMany({ where: { status: EngineCallStatus.retrying, ...EngineCallKeys.ofRequest(request.uuid) }, data: { status: EngineCallStatus.failed } });
        await activeClient().mediaWindow.deleteMany({ where: { requestUuid: request.uuid } });

        if (request.mediaId) await this.queue.enqueue(ProcessType.MEDIA_RELEASE, { mediaId: request.mediaId });
    }
}
