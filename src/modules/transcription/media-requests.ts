import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Prisma, ProcessType, RequestSource, RequestStatus, type Request } from "@prisma/client";
import { PrismaService } from "../../database/prisma.service";
import { activeClient, runTransaction } from "../../database/transaction-context";
import { EngineError } from "../engine/engine.error";
import { EventOutbox } from "../events/event-outbox";
import { ProcessQueueService } from "../queue/process-queue.service";
import QueuePriority from "../requests/queue-priority";
import { RequestLedger } from "../requests/request-ledger";

/**
 * Asks the requester for the address of a medium when its request reaches its
 * turn (`media_requested`), and asks again when the answer, `provide_media`,
 * does not come within `MEDIA_REQUEST_TIMEOUT_MS`; after `MEDIA_REQUEST_ATTEMPTS`
 * questions the request fails with `media_unreachable`.
 *
 * The address is asked for only then so that a short-lived read grant is
 * still valid when the medium is read, and only as many requests wait for it
 * at once as the engine has slots, so that few addresses are ever open. When
 * the grant ran out before the engine read the medium (a long wait for a
 * window, an engine that restarted and lost it), a new address is asked for
 * instead of failing the request.
 */
@Injectable()
export class MediaRequests {
    /** How long a job whose request waits for its medium waits before looking again. */
    public static readonly WAIT_MS = 10_000;

    /** How many requests one sweep looks at, per kind of check. */
    private static readonly SWEEP_BATCH = 500;

    private readonly logger = new Logger(MediaRequests.name);

    private readonly timeoutMs: number;

    private readonly attempts: number;

    public constructor(
        config: ConfigService,
        private readonly prisma: PrismaService,
        private readonly ledger: RequestLedger,
        private readonly outbox: EventOutbox,
        private readonly queue: ProcessQueueService,
    ) {
        this.timeoutMs = config.getOrThrow<number>("MEDIA_REQUEST_TIMEOUT_MS");
        this.attempts = config.getOrThrow<number>("MEDIA_REQUEST_ATTEMPTS");
    }

    /**
     * Whether an error of the engine means the address of the medium no
     * longer opens it: the read grant ran out.
     *
     * @param error - What the engine answered.
     * @returns Whether a new address may help.
     */
    public static expired(error: unknown): boolean {
        return error instanceof EngineError && error.code === "media_access_denied";
    }

    /**
     * Asks the requester for the medium of a request whose turn has come.
     *
     * @param request - The request, queued without an address.
     * @returns Whether it was asked now.
     */
    public async ask(request: Request): Promise<boolean> {
        return await runTransaction(async () => {
            const moved = await this.ledger.move(request.uuid, [RequestStatus.QUEUED], RequestStatus.AWAITING_MEDIA, { mediaRequestedAt: new Date(), mediaRequests: { increment: 1 } }, "media_requested");

            if (!moved) return false;

            await this.outbox.record([{ name: "media_requested", body: { request: RequestLedger.referenceOf(moved), attempt: moved.mediaRequests } }]);

            return true;
        });
    }

    /**
     * Asks for a new address after the one given stopped opening the medium.
     * A request being planned goes back to waiting for its medium; one being
     * transcribed keeps its windows and only drops the address, so that its
     * windows wait for the new one. Only orders are asked again: whoever calls
     * the API gives the address and is told it failed.
     *
     * @param request - The request, as the job read it.
     * @returns Whether the request now waits for a new address; false when it
     *          is not an order or has run out of questions, and must fail.
     */
    public async renew(request: Request): Promise<boolean> {
        if (request.source !== RequestSource.order || request.mediaRequests >= this.attempts) return false;

        return await runTransaction(async () => {
            const data = { mediaUrl: null, mediaRequestedAt: new Date(), mediaRequests: { increment: 1 } };
            let attempt: number | null;

            if (request.status === RequestStatus.PLANNING) {
                const moved = await this.ledger.move(request.uuid, [RequestStatus.PLANNING], RequestStatus.AWAITING_MEDIA, data, "media_expired");

                attempt = moved?.mediaRequests ?? null;
            } else {
                const { count } = await activeClient().request.updateMany({ where: { uuid: request.uuid, status: request.status, mediaUrl: request.mediaUrl }, data });

                attempt = count === 1 ? request.mediaRequests + 1 : null;
            }

            if (attempt !== null) {
                await this.outbox.record([{ name: "media_requested", body: { request: RequestLedger.referenceOf(request), attempt } }]);
            }

            return true;
        });
    }

    /**
     * Asks again for the media not given in time, fails the requests that ran
     * out of questions, and queues the plan of any queued request that has no
     * plan waiting for it.
     *
     * @param now - The time to judge by.
     * @returns How many were asked again, how many failed and how many plans were queued.
     */
    public async sweep(now = new Date()): Promise<{ asked: number; failed: number; requeued: number }> {
        const late = await this.prisma.request.findMany({
            where: {
                mediaRequestedAt: { lt: new Date(now.getTime() - this.timeoutMs) },
                OR: [{ status: RequestStatus.AWAITING_MEDIA }, { status: RequestStatus.TRANSCRIBING, mediaUrl: null }],
            },
            take: MediaRequests.SWEEP_BATCH,
        });
        let asked = 0;
        let failed = 0;

        for (const request of late) {
            if (request.mediaRequests >= this.attempts) {
                if (await this.ledger.fail(request.uuid, { reason_code: "media_unreachable", message: "The requester did not give the address of the medium.", retryable: true, attempts: request.mediaRequests })) failed++;

                continue;
            }

            await runTransaction(async () => {
                const updated = await activeClient().request.updateMany({ where: { uuid: request.uuid, status: request.status, mediaUrl: null, mediaRequests: request.mediaRequests }, data: { mediaRequestedAt: now, mediaRequests: { increment: 1 } } });

                if (updated.count === 0) return;

                await this.outbox.record([{ name: "media_requested", body: { request: RequestLedger.referenceOf(request), attempt: request.mediaRequests + 1 } }]);
                asked++;
            });
        }

        const requeued = await this.requeueStranded();

        if (asked + failed + requeued > 0) this.logger.warn(`Media sweep: asked again for ${asked}, failed ${failed}, queued ${requeued} missing plans`);

        return { asked, failed, requeued };
    }

    /**
     * Queues the plan of the requests that wait in the queue without one, with
     * their medium or without it (a plan that finished because its request
     * was put back in the queue meanwhile). The queue refuses what is already
     * queued, so this only adds what is missing.
     *
     * @returns How many plans were queued.
     */
    private async requeueStranded(): Promise<number> {
        // Raw SQL for efficiency: only the requests without an unfinished plan, found by the unique dedupe key, instead of every queued request.
        const queued = await this.prisma.$queryRaw<Pick<Request, "uuid" | "source" | "priority" | "mediaUrl">[]>(Prisma.sql`
            SELECT r."uuid", r."source", r."priority", r."media_url" AS "mediaUrl"
            FROM "transcription"."request" r
            WHERE r."status" = 'QUEUED'
              AND NOT EXISTS (
                  SELECT 1 FROM "operations"."process_queue" q
                  WHERE q."dedupe_key" = ${`${ProcessType.TRANSCRIPTION_PLAN}|`} || r."uuid"::text
                    AND q."status" IN ('PENDING', 'RETRYING', 'PROCESSING'))
            ORDER BY r."created_at"
            LIMIT ${MediaRequests.SWEEP_BATCH}`);
        const byPriority = new Map<number, { requestUuid: string }[]>();

        for (const request of queued) {
            const priority = QueuePriority.of(request) - (request.mediaUrl ? 1 : 0);

            byPriority.set(priority, [...(byPriority.get(priority) ?? []), { requestUuid: request.uuid }]);
        }

        let requeued = 0;

        for (const [priority, details] of byPriority) {
            requeued += await this.queue.enqueueMany(ProcessType.TRANSCRIPTION_PLAN, details, { priority });
        }

        return requeued;
    }
}
