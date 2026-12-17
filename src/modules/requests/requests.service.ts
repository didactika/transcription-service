import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Prisma, RequestSource, RequestStatus, type Request } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { PrismaService } from "../../database/prisma.service";
import { activeClient, runTransaction } from "../../database/transaction-context";
import { ProblemError } from "../../shared/http/problem.error";
import CursorUtils from "../../shared/utils/cursor.utils";
import SubtitleFormats from "../assembly/subtitle-formats";
import MediaAddress from "./media-address";
import { RequestLedger } from "./request-ledger";
import { TranscriptionCursorSchema } from "./request.schemas";
import RequestViews from "./request.views";
import type { RenderedResult, RequestOptions, Requester, ResultQuery, Submission, ProvideMediaOrder, TranscribeMediaOrder, TranscriptionBody, TranscriptionListQuery, TranscriptionView } from "../../types/requests/requests.types";
import type { FailureInput } from "../../types/requests/failure.types";
import type { GivenMedium } from "../../types/requests/request-progress.types";
import type { PageSlice } from "../../types/http/hal.types";
import type { TranscriptSegment } from "../../types/transcription/transcription.types";

/** The requester of every order that arrives through the bus. */
export const ORDER_REQUESTER: Requester = { subject: "order", source: RequestSource.order, seesAll: true };

/** The statuses whose windows may wait for a new address of their medium. */
const WINDOW_STATUSES: readonly RequestStatus[] = [RequestStatus.PREPARED, RequestStatus.TRANSCRIBING];

/**
 * Asks for, cancels and reads transcriptions. The API and the worker, which
 * applies the orders of the bus, both go through here, so that the same
 * request gives the same result whichever way it arrives. A repeated
 * `request.uuid` creates no new work, also once its request has passed its
 * retention.
 */
@Injectable()
export class RequestsService {
    private readonly logger = new Logger(RequestsService.name);

    private readonly allowedHosts: readonly string[];

    private readonly allowPrivate: boolean;

    public constructor(
        config: ConfigService,
        private readonly prisma: PrismaService,
        private readonly ledger: RequestLedger,
    ) {
        this.allowedHosts = config.getOrThrow<string[]>("MEDIA_ALLOWED_HOSTS").map((host) => host.toLowerCase());
        this.allowPrivate = config.getOrThrow<boolean>("ALLOW_PRIVATE_NETWORKS");
    }

    /**
     * Asks for a transcription through the API. An address that cannot be read
     * is refused at once, with nothing stored.
     *
     * @param requester - Who asks.
     * @param body - The request.
     * @returns The request and whether it is new.
     * @throws ProblemError 409 when the `request.uuid` belongs to another requester or to a request past its retention.
     */
    public async submit(requester: Requester, body: TranscriptionBody): Promise<Submission> {
        const address = MediaAddress.check(body.media.url, this.allowedHosts, this.allowPrivate);

        if (!address.ok) throw ProblemError.unprocessable(address.failure.reason_code, address.failure.message);

        return await this.store(requester, body.request.uuid ?? randomUUID(), body, address.host);
    }

    /**
     * Takes many orders `transcribe_media` at once, in the transaction of the
     * caller: one query finds those already known (also past their retention),
     * one insert creates the new requests and one per priority queues their
     * plans. An order whose address may not be read creates its request
     * rejected and publishes `transcription_failed`, because whoever sent the
     * order waits for an event.
     *
     * @param orders - The orders, validated.
     * @returns How many requests were created.
     */
    public async submitOrders(orders: readonly TranscribeMediaOrder[]): Promise<number> {
        const uuids = orders.map((one) => one.request.uuid);
        const known = new Set((await activeClient().request.findMany({ where: { uuid: { in: uuids } }, select: { uuid: true } })).map((one) => one.uuid));
        const retired = (await activeClient().requestTombstone.findMany({ where: { uuid: { in: uuids.filter((uuid) => !known.has(uuid)) } }, select: { uuid: true } })).map((one) => one.uuid);
        const fresh: Prisma.RequestCreateManyInput[] = [];
        const refused: { row: Prisma.RequestCreateManyInput; failure: FailureInput }[] = [];

        if (retired.length > 0) this.logger.warn(`Ignored ${retired.length} orders whose request.uuid belonged to a request past its retention: ${retired.slice(0, 5).join(", ")}`);

        for (const uuid of retired) known.add(uuid);

        for (const order of orders) {
            if (known.has(order.request.uuid)) continue;

            known.add(order.request.uuid);

            if (!order.media.url) {
                fresh.push(this.columnsOf(ORDER_REQUESTER, order.request.uuid, order, "", null));

                continue;
            }

            const address = MediaAddress.check(order.media.url, this.allowedHosts, this.allowPrivate);

            if (address.ok) fresh.push(this.columnsOf(ORDER_REQUESTER, order.request.uuid, order, address.host, order.media.url));
            else refused.push({ row: this.columnsOf(ORDER_REQUESTER, order.request.uuid, order, address.host, null), failure: address.failure });
        }

        const created = await this.ledger.open(fresh);

        return created.length + await this.ledger.openFailed(refused);
    }

    /**
     * Takes many orders `cancel_transcription` at once, in the transaction of
     * the caller: see {@link RequestLedger.cancel}.
     *
     * @param uuids - The requests.
     * @returns How many requests were canceled now.
     */
    public async cancelOrders(uuids: readonly string[]): Promise<number> {
        return (await this.ledger.cancel(uuids, ORDER_REQUESTER)).length;
    }

    /**
     * Takes many orders `provide_media` at once, in the transaction of the
     * caller: the address of the medium of requests that asked for it with
     * `media_requested`. One read for the requests whose address is refused,
     * which are rejected, and two statements for the others (see
     * {@link RequestLedger.giveMedia}). An order for a request that is not
     * waiting for its medium does nothing. When several orders of the batch
     * give the medium of one request, only the newest by `fired_at` counts,
     * whatever order they arrived in: an older address changes nothing.
     *
     * @param orders - The orders, validated.
     * @returns How many requests took their address.
     */
    public async provideMedia(orders: readonly ProvideMediaOrder[]): Promise<number> {
        const given: GivenMedium[] = [];
        const refused = new Map<string, FailureInput>();

        for (const order of RequestsService.newestPerRequest(orders)) {
            const address = MediaAddress.check(order.media.url, this.allowedHosts, this.allowPrivate);

            if (address.ok) given.push({ uuid: order.request.uuid, url: order.media.url, host: address.host, contentType: order.media.content_type ?? null });
            else refused.set(order.request.uuid, address.failure);
        }

        if (refused.size > 0) {
            const waiting = await activeClient().request.findMany({
                where: { uuid: { in: [...refused.keys()] }, OR: [{ status: RequestStatus.AWAITING_MEDIA }, { status: { in: [...WINDOW_STATUSES] }, mediaUrl: null }] },
                select: { uuid: true, mediaRequests: true },
            });

            for (const request of waiting) await this.ledger.fail(request.uuid, { ...refused.get(request.uuid)!, attempts: request.mediaRequests });
        }

        return await this.ledger.giveMedia(given.filter((one) => !refused.has(one.uuid)));
    }

    /**
     * Cancels a transcription through the API. A transcription that already
     * ended is left as it is, with its result. Only the requester that asked
     * for it may cancel it: `transcriptions:read_all` lets read the
     * transcriptions of others, not cancel them.
     *
     * @param requester - Who asks.
     * @param uuid - The request.
     * @returns The request after the cancellation.
     */
    public async cancel(requester: Requester, uuid: string): Promise<TranscriptionView> {
        await this.owned(requester, uuid);
        await this.ledger.cancel([uuid], requester);

        return RequestViews.transcription(await this.visible(requester, uuid));
    }

    /**
     * Reads a request.
     *
     * @param requester - Who asks.
     * @param uuid - The request.
     * @returns The request.
     */
    public async get(requester: Requester, uuid: string): Promise<TranscriptionView> {
        return RequestViews.transcription(await this.visible(requester, uuid));
    }

    /**
     * Lists the requests the requester may see, newest first, one page by
     * number or, with a cursor, the page after the one the cursor ends. By
     * cursor the list is counted once, on its first page, and the count
     * travels in the cursor: walking a long list reads each page by its
     * position, never counting nor skipping what came before.
     *
     * @param requester - Who asks.
     * @param query - Filters and page.
     * @returns One page, the size of the whole list and, by cursor, the cursor of the next page.
     * @throws ProblemError 400 when both `page` and `cursor` are given, or the cursor is not one of this service.
     */
    public async list(requester: Requester, query: TranscriptionListQuery): Promise<PageSlice<TranscriptionView>> {
        if (query.page !== undefined && query.cursor !== undefined) throw ProblemError.invalid("Send page or cursor, not both.");

        const where: Prisma.RequestWhereInput = {
            ...(requester.seesAll ? {} : { owner: requester.subject }),
            ...(query.status ? { status: query.status.toUpperCase() as RequestStatus } : {}),
            ...(query.reference !== undefined ? { reference: query.reference } : {}),
        };
        const after = query.cursor ? CursorUtils.decode(query.cursor, TranscriptionCursorSchema) : null;
        const page = query.page ?? 1;
        const [total, rows] = await Promise.all([
            after ? Promise.resolve(Number(after.total)) : this.prisma.request.count({ where }),
            this.prisma.request.findMany({
                where: after ? { AND: [where, { OR: [{ createdAt: { lt: new Date(after.created_at) } }, { createdAt: new Date(after.created_at), uuid: { lt: after.uuid } }] }] } : where,
                orderBy: [{ createdAt: "desc" }, { uuid: "desc" }],
                ...(after ? {} : { skip: (page - 1) * query.limit }),
                take: query.limit + 1,
            }),
        ]);
        const items = rows.slice(0, query.limit);
        const last = items.at(-1);
        const cursorMode = query.cursor !== undefined;

        return {
            data: items.map((row) => RequestViews.transcription(row)),
            total,
            page: cursorMode ? 1 : page,
            limit: query.limit,
            cursorMode,
            nextCursor: cursorMode && rows.length > query.limit && last ? CursorUtils.encode({ created_at: last.createdAt.toISOString(), uuid: last.uuid, total: String(total) }) : null,
        };
    }

    /**
     * Reads the result of a completed request.
     *
     * @param requester - Who asks.
     * @param uuid - The request.
     * @param query - Format, and whether to add the timed words.
     * @returns The result in the format asked for.
     */
    public async result(requester: Requester, uuid: string, query: ResultQuery): Promise<RenderedResult> {
        const request = await this.visible(requester, uuid);

        if (request.status !== RequestStatus.COMPLETED) {
            throw ProblemError.conflict("result_not_ready", `The transcription is ${request.status.toLowerCase()}; a result exists only once it is completed.`);
        }

        const transcript = await this.prisma.transcript.findUnique({ where: { requestUuid: uuid } });

        if (!transcript) throw new ProblemError(410, "result_expired", "The result has passed its retention and was deleted.");

        const segments = transcript.segments as unknown as TranscriptSegment[];

        switch (query.format) {
            case "vtt":
                return { contentType: "text/vtt; charset=utf-8", body: SubtitleFormats.vtt(segments) };
            case "srt":
                return { contentType: "application/x-subrip; charset=utf-8", body: SubtitleFormats.srt(segments) };
            case "text":
                return { contentType: "text/plain; charset=utf-8", body: SubtitleFormats.text(segments) };
            default:
                return { contentType: "application/json", body: RequestViews.result(request, transcript, query.words) };
        }
    }

    private async store(requester: Requester, uuid: string, body: Pick<TranscriptionBody, "request" | "media" | "options">, host: string): Promise<Submission> {
        try {
            return await runTransaction(async () => {
                const existing = await activeClient().request.findUnique({ where: { uuid } });

                if (existing) return this.repeated(requester, existing);

                if (await activeClient().requestTombstone.findUnique({ where: { uuid } })) {
                    throw ProblemError.conflict("request_uuid_expired", "This request.uuid belonged to a transcription past its retention; ask with a new one.");
                }

                const opened = await this.ledger.open([this.columnsOf(requester, uuid, body, host, body.media.url)]);
                const request = await activeClient().request.findUniqueOrThrow({ where: { uuid } });

                return opened.length > 0 ? { request, created: true } : this.repeated(requester, request);
            });
        } catch (error) {
            if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") throw error;

            return this.repeated(requester, await this.prisma.request.findUniqueOrThrow({ where: { uuid } }));
        }
    }

    private repeated(requester: Requester, existing: Request): Submission {
        if (existing.owner !== requester.subject) {
            throw ProblemError.conflict("request_uuid_taken", "Another requester already used this request.uuid.");
        }

        return { request: existing, created: false };
    }

    private columnsOf(requester: Requester, uuid: string, body: Pick<TranscriptionBody, "request"> & { options: RequestOptions; media: { content_type?: string | undefined } }, host: string, url: string | null): Prisma.RequestCreateManyInput {
        return {
            uuid,
            reference: body.request.reference ?? null,
            priority: body.request.priority,
            source: requester.source,
            owner: requester.subject,
            mediaUrl: url,
            mediaHost: host,
            mediaContentType: body.media.content_type ?? null,
            options: body.options as unknown as Prisma.InputJsonValue,
            status: RequestStatus.QUEUED,
            history: [],
        };
    }

    /**
     * The orders that count, one per request: the newest by `fired_at`, the
     * later in the batch when two were fired at the same instant.
     *
     * @param orders - The orders of a batch.
     * @returns The newest order of each request.
     */
    private static newestPerRequest(orders: readonly ProvideMediaOrder[]): ProvideMediaOrder[] {
        const newest = new Map<string, ProvideMediaOrder>();

        for (const order of orders) {
            const kept = newest.get(order.request.uuid);

            if (!kept || Date.parse(order.fired_at) >= Date.parse(kept.fired_at)) newest.set(order.request.uuid, order);
        }

        return [...newest.values()];
    }

    private async owned(requester: Requester, uuid: string): Promise<Request> {
        const request = await this.prisma.request.findUnique({ where: { uuid } });

        if (!request || request.owner !== requester.subject) throw ProblemError.notFound("Transcription");

        return request;
    }

    private async visible(requester: Requester, uuid: string): Promise<Request> {
        const request = await this.prisma.request.findUnique({ where: { uuid } });

        if (!request || (!requester.seesAll && request.owner !== requester.subject)) throw ProblemError.notFound("Transcription");

        return request;
    }
}
