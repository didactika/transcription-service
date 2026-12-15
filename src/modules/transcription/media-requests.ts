import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { RequestStatus, type Request } from "@prisma/client";
import { PrismaService } from "../../database/prisma.service";
import { runTransaction } from "../../database/transaction-context";
import { EventOutbox } from "../events/event-outbox";
import { RequestLedger } from "../requests/request-ledger";

/**
 * Asks the requester for the address of a medium when its request reaches its
 * turn (`media_requested`), and asks again when the answer, `provide_media`,
 * does not come within `MEDIA_REQUEST_TIMEOUT_MS`; after `MEDIA_REQUEST_ATTEMPTS`
 * questions the request fails with `media_unreachable`.
 *
 * The address is asked for only then so that a short-lived read grant is
 * still valid when the medium is read, and only as many requests wait for it
 * at once as the engine has slots, so that few addresses are ever open.
 */
@Injectable()
export class MediaRequests {
    private readonly logger = new Logger(MediaRequests.name);

    private readonly timeoutMs: number;

    private readonly attempts: number;

    public constructor(
        config: ConfigService,
        private readonly prisma: PrismaService,
        private readonly ledger: RequestLedger,
        private readonly outbox: EventOutbox,
    ) {
        this.timeoutMs = config.getOrThrow<number>("MEDIA_REQUEST_TIMEOUT_MS");
        this.attempts = config.getOrThrow<number>("MEDIA_REQUEST_ATTEMPTS");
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
     * Asks again for the media not given in time, and fails the requests that
     * ran out of questions.
     *
     * @param now - The time to judge by.
     * @returns How many were asked again and how many failed.
     */
    public async sweep(now = new Date()): Promise<{ asked: number; failed: number }> {
        const late = await this.prisma.request.findMany({ where: { status: RequestStatus.AWAITING_MEDIA, mediaRequestedAt: { lt: new Date(now.getTime() - this.timeoutMs) } }, take: 500 });
        let asked = 0;
        let failed = 0;

        for (const request of late) {
            if (request.mediaRequests >= this.attempts) {
                if (await this.ledger.fail(request.uuid, { reason_code: "media_unreachable", message: "The requester did not give the address of the medium.", retryable: true, attempts: request.mediaRequests })) failed++;

                continue;
            }

            await runTransaction(async () => {
                const updated = await this.prisma.request.updateMany({ where: { uuid: request.uuid, status: RequestStatus.AWAITING_MEDIA, mediaRequests: request.mediaRequests }, data: { mediaRequestedAt: now, mediaRequests: { increment: 1 } } });

                if (updated.count === 0) return;

                await this.outbox.record([{ name: "media_requested", body: { request: RequestLedger.referenceOf(request), attempt: request.mediaRequests + 1 } }]);
                asked++;
            });
        }

        if (asked + failed > 0) this.logger.warn(`Media not given in time: asked again for ${asked}, failed ${failed}`);

        return { asked, failed };
    }
}
