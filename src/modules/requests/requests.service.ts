import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Prisma, ProcessType, RequestSource, RequestStatus, type Request } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { PrismaService } from "../../database/prisma.service";
import { activeClient, runTransaction } from "../../database/transaction-context";
import { ProblemError } from "../../shared/http/problem.error";
import CursorUtils from "../../shared/utils/cursor.utils";
import SubtitleFormats from "../assembly/subtitle-formats";
import { EventOutbox } from "../events/event-outbox";
import { ProcessQueueService } from "../queue/process-queue.service";
import QueuePriority from "./queue-priority";
import MediaAddress from "./media-address";
import { RequestLedger } from "./request-ledger";
import RequestViews from "./request.views";
import type { CancelTranscriptionOrder, RenderedResult, Requester, ResultQuery, Submission, ProvideMediaOrder, TranscribeMediaOrder, TranscriptionBody, TranscriptionListQuery, TranscriptionView } from "../../types/requests/requests.types";
import type { PageSlice } from "../../types/http/hal.types";
import type { TranscriptSegment } from "../../types/transcription/transcription.types";

/** The requester of every order that arrives through the bus. */
export const ORDER_REQUESTER: Requester = { subject: "order", source: RequestSource.order, seesAll: true };

/** How a priority of a request becomes a priority of the queue: lower is claimed first. */

/**
 * Asks for, cancels and reads transcriptions. The API and the subscriber both
 * go through here, so that the same request gives the same result whichever
 * way it arrives. A repeated `request.uuid` creates no new work.
 */
@Injectable()
export class RequestsService {
    private readonly allowedHosts: readonly string[];

    private readonly allowPrivate: boolean;

    public constructor(
        config: ConfigService,
        private readonly prisma: PrismaService,
        private readonly ledger: RequestLedger,
        private readonly outbox: EventOutbox,
        private readonly queue: ProcessQueueService,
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
     */
    public async submit(requester: Requester, body: TranscriptionBody): Promise<Submission> {
        const address = MediaAddress.check(body.media.url, this.allowedHosts, this.allowPrivate);

        if (!address.ok) throw ProblemError.unprocessable(address.failure.reason_code, address.failure.message);

        return await this.store(requester, body.request.uuid ?? randomUUID(), body, address.host);
    }

    /**
     * Takes the order `transcribe_media`. An address that cannot be read fails the
     * request at once and publishes `transcription_failed`, because whoever sent
     * the order waits for an event.
     *
     * @param order - The order.
     * @returns The request and whether it is new.
     */
    public async submitOrder(order: TranscribeMediaOrder): Promise<Submission> {
        if (!order.media.url) return await this.store(ORDER_REQUESTER, order.request.uuid, { ...order, media: { ...order.media, url: "" } }, "");

        const located = { ...order, media: { ...order.media, url: order.media.url } };
        const address = MediaAddress.check(located.media.url, this.allowedHosts, this.allowPrivate);

        if (address.ok) return await this.store(ORDER_REQUESTER, order.request.uuid, located, address.host);

        return await runTransaction(async () => {
            const existing = await activeClient().request.findUnique({ where: { uuid: order.request.uuid } });

            if (existing) return { request: existing, created: false };

            const request = await activeClient().request.create({
                data: {
                    ...this.columnsOf(ORDER_REQUESTER, order.request.uuid, located, address.host),
                    mediaUrl: null,
                    status: RequestStatus.FAILED,
                    failure: address.failure as unknown as Prisma.InputJsonValue,
                    finishedAt: new Date(),
                    history: [RequestsService.step("failed", address.failure.reason_code)] as Prisma.InputJsonValue,
                },
            });

            await this.outbox.record([{ name: "transcription_failed", body: { request: RequestLedger.referenceOf(request), failure: address.failure } }]);

            return { request, created: true };
        });
    }

    /**
     * Takes many orders `transcribe_media` at once, in the transaction of the
     * caller: one query to find those already known, one insert for the new
     * requests and one per priority for their plans. An order whose address
     * may not be read goes the way of {@link submitOrder}, which fails it.
     *
     * @param orders - The orders, validated.
     * @returns How many requests were created.
     */
    public async submitOrders(orders: readonly TranscribeMediaOrder[]): Promise<number> {
        const known = new Set((await activeClient().request.findMany({ where: { uuid: { in: orders.map((one) => one.request.uuid) } }, select: { uuid: true } })).map((one) => one.uuid));
        const fresh: Prisma.RequestCreateManyInput[] = [];
        const refused: TranscribeMediaOrder[] = [];

        for (const order of orders) {
            if (known.has(order.request.uuid)) continue;

            known.add(order.request.uuid);

            if (!order.media.url) {
                fresh.push(this.queuedRow({ ...order, media: { ...order.media, url: "" } }, ""));

                continue;
            }

            const located = { ...order, media: { ...order.media, url: order.media.url } };
            const address = MediaAddress.check(located.media.url, this.allowedHosts, this.allowPrivate);

            if (address.ok) fresh.push(this.queuedRow(located, address.host));
            else refused.push(order);
        }

        if (fresh.length > 0) {
            const created = await activeClient().request.createManyAndReturn({ data: fresh, skipDuplicates: true, select: { uuid: true, source: true, priority: true } });
            const byPriority = new Map<number, { requestUuid: string }[]>();

            for (const request of created) {
                const priority = QueuePriority.of(request);

                byPriority.set(priority, [...(byPriority.get(priority) ?? []), { requestUuid: request.uuid }]);
            }

            for (const [priority, plans] of byPriority) await this.queue.enqueueMany(ProcessType.TRANSCRIPTION_PLAN, plans, { priority });
        }

        for (const order of refused) await this.submitOrder(order);

        return fresh.length;
    }

    /**
     * Takes many orders `cancel_transcription` at once, in the transaction of
     * the caller. Requests still waiting in the queue, with nothing done yet,
     * are canceled with one statement; those already being worked on go the
     * way of {@link RequestLedger.cancel}; an order for a request not known yet
     * leaves it canceled, so that its order changes nothing when it arrives.
     *
     * @param uuids - The requests.
     * @returns How many requests were canceled now.
     */
    public async cancelOrders(uuids: readonly string[]): Promise<number> {
        const unique = [...new Set(uuids)];
        const rows = await activeClient().request.findMany({ where: { uuid: { in: unique } }, select: { uuid: true, status: true } });
        const known = new Map(rows.map((row) => [row.uuid, row.status]));
        const waiting = rows.filter((row) => row.status === RequestStatus.QUEUED || row.status === RequestStatus.AWAITING_MEDIA).map((row) => row.uuid);
        const working = rows.filter((row) => row.status !== RequestStatus.CANCELED && !waiting.includes(row.uuid)).map((row) => row.uuid);
        const unknown = unique.filter((uuid) => !known.has(uuid));
        let canceled = 0;

        if (waiting.length > 0) {
            // Raw SQL for efficiency: one statement cancels every waiting request and appends the step to its history.
            const done = await activeClient().$queryRaw<{ uuid: string; reference: string | null }[]>(Prisma.sql`
                UPDATE "transcription"."request"
                SET "status" = 'CANCELED'::"transcription"."RequestStatus",
                    "media_url" = NULL,
                    "finished_at" = now(),
                    "updated_at" = now(),
                    "history" = "history" || jsonb_build_array(jsonb_build_object('status', 'canceled', 'reason', 'canceled', 'at', to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')))
                WHERE "uuid" = ANY(${waiting}::uuid[]) AND "status" IN ('QUEUED', 'AWAITING_MEDIA')
                RETURNING "uuid"::text AS "uuid", "reference"`);

            await activeClient().processQueue.deleteMany({ where: { type: ProcessType.TRANSCRIPTION_PLAN, status: { in: ["PENDING", "RETRYING"] }, OR: done.map((one) => ({ details: { path: ["requestUuid"], equals: one.uuid } })) } });
            await this.outbox.record(done.map((one) => ({ name: "transcription_canceled" as const, body: { request: RequestLedger.referenceOf(one) } })));
            canceled += done.length;
        }

        for (const uuid of working) if (await this.ledger.cancel(uuid)) canceled++;

        if (unknown.length > 0) {
            const created = await activeClient().request.createManyAndReturn({
                data: unknown.map((uuid) => ({
                    uuid,
                    source: RequestSource.order,
                    owner: ORDER_REQUESTER.subject,
                    mediaHost: "",
                    options: {},
                    status: RequestStatus.CANCELED,
                    finishedAt: new Date(),
                    history: [RequestsService.step("canceled", "canceled before it arrived")] as Prisma.InputJsonValue,
                })),
                skipDuplicates: true,
            });

            await this.outbox.record(created.map((one) => ({ name: "transcription_canceled" as const, body: { request: RequestLedger.referenceOf(one) } })));
            canceled += created.length;
        }

        return canceled;
    }

    /**
     * Takes the order `provide_media`: the address of the medium of a request
     * that asked for it with `media_requested`. The request goes back to the
     * queue ahead of the others of its priority, since its turn had come. An
     * address that is not allowed fails the request; an order for a request
     * that is not waiting for its medium does nothing.
     *
     * @param order - The order.
     */
    public async provideMedia(order: ProvideMediaOrder): Promise<void> {
        const address = MediaAddress.check(order.media.url, this.allowedHosts, this.allowPrivate);

        await runTransaction(async () => {
            const request = await activeClient().request.findUnique({ where: { uuid: order.request.uuid } });

            const transcribing = request?.status === RequestStatus.TRANSCRIBING && !request.mediaUrl;

            if (!request || (request.status !== RequestStatus.AWAITING_MEDIA && !transcribing)) return;

            if (!address.ok) {
                await this.ledger.fail(request.uuid, { ...address.failure, attempts: request.mediaRequests });

                return;
            }

            const media = { mediaUrl: order.media.url, mediaHost: address.host, mediaContentType: order.media.content_type ?? request.mediaContentType };

            if (transcribing) {
                const { count } = await activeClient().request.updateMany({ where: { uuid: request.uuid, status: RequestStatus.TRANSCRIBING, mediaUrl: null }, data: media });
                const windows = Array.from({ length: request.windowsTotal }, (_, index) => ({ requestUuid: request.uuid, index }));

                if (count === 1) await this.queue.wake(ProcessType.TRANSCRIPTION_WINDOW, windows);

                return;
            }

            const moved = await this.ledger.move(request.uuid, [RequestStatus.AWAITING_MEDIA], RequestStatus.QUEUED, media, "media_provided");

            if (!moved) return;

            const plan = { requestUuid: request.uuid };

            await this.queue.enqueue(ProcessType.TRANSCRIPTION_PLAN, plan, { priority: QueuePriority.of(request) - 1 });
            await this.queue.wake(ProcessType.TRANSCRIPTION_PLAN, [plan]);
        });
    }

    /**
     * Cancels a transcription through the API.
     *
     * @param requester - Who asks.
     * @param uuid - The request.
     * @returns The request after the cancellation.
     */
    public async cancel(requester: Requester, uuid: string): Promise<TranscriptionView> {
        await this.visible(requester, uuid);
        await this.ledger.cancel(uuid);

        return RequestViews.transcription(await this.visible(requester, uuid));
    }

    /**
     * Takes the order `cancel_transcription`. A cancellation that arrives before
     * its request leaves a canceled request behind, so that the request, when it
     * arrives, creates no work: the orders may come in any order.
     *
     * @param order - The order.
     */
    public async cancelOrder(order: CancelTranscriptionOrder): Promise<void> {
        await runTransaction(async () => {
            const existing = await activeClient().request.findUnique({ where: { uuid: order.request.uuid } });

            if (existing) {
                await this.ledger.cancel(existing.uuid);

                return;
            }

            const created = await activeClient().request.createManyAndReturn({
                data: [{
                    uuid: order.request.uuid,
                    source: RequestSource.order,
                    owner: ORDER_REQUESTER.subject,
                    mediaHost: "",
                    options: {},
                    status: RequestStatus.CANCELED,
                    finishedAt: new Date(),
                    history: [RequestsService.step("canceled", "canceled before it arrived")] as Prisma.InputJsonValue,
                }],
                skipDuplicates: true,
            });

            if (created.length > 0) {
                await this.outbox.record([{ name: "transcription_canceled", body: { request: RequestLedger.referenceOf(created[0]!) } }]);
            } else {
                await this.ledger.cancel(order.request.uuid);
            }
        });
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
     * number or, with a cursor, the page after the one the cursor ends.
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
        const after = query.cursor ? CursorUtils.decode(query.cursor, ["created_at", "uuid"]) : null;
        const page = query.page ?? 1;
        const [total, rows] = await Promise.all([
            this.prisma.request.count({ where }),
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
            nextCursor: cursorMode && rows.length > query.limit && last ? CursorUtils.encode({ created_at: last.createdAt.toISOString(), uuid: last.uuid }) : null,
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

    /**
     * A step of the history, stamped now.
     *
     * @param status - The status reached.
     * @param reason - Why, when it matters.
     * @returns The step.
     */
    public static step(status: string, reason?: string): Record<string, string> {
        return { status, at: new Date().toISOString(), ...(reason ? { reason } : {}) };
    }

    private async store(requester: Requester, uuid: string, body: Pick<TranscriptionBody, "request" | "media" | "options">, host: string): Promise<Submission> {
        try {
            return await runTransaction(async () => {
                const existing = await activeClient().request.findUnique({ where: { uuid } });

                if (existing) return this.repeated(requester, existing);

                const request = await activeClient().request.create({
                    data: {
                        ...this.columnsOf(requester, uuid, body, host),
                        status: RequestStatus.QUEUED,
                        history: [RequestsService.step("queued")] as Prisma.InputJsonValue,
                    },
                });

                await this.queue.enqueue(ProcessType.TRANSCRIPTION_PLAN, { requestUuid: uuid }, { priority: QueuePriority.of(request) });

                return { request, created: true };
            });
        } catch (error) {
            if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") throw error;

            return this.repeated(requester, await this.prisma.request.findUniqueOrThrow({ where: { uuid } }));
        }
    }

    private repeated(requester: Requester, existing: Request): Submission {
        if (!requester.seesAll && existing.owner !== requester.subject) {
            throw ProblemError.conflict("request_uuid_taken", "Another requester already used this request.uuid.");
        }

        return { request: existing, created: false };
    }

    private queuedRow(order: Pick<TranscriptionBody, "request" | "media" | "options"> & { request: { uuid: string } }, host: string): Prisma.RequestCreateManyInput {
        return { ...this.columnsOf(ORDER_REQUESTER, order.request.uuid, order, host), status: RequestStatus.QUEUED, history: [RequestsService.step("queued")] as Prisma.InputJsonValue } as Prisma.RequestCreateManyInput;
    }

    private columnsOf(requester: Requester, uuid: string, body: Pick<TranscriptionBody, "request" | "media" | "options">, host: string): Prisma.RequestCreateInput {
        return {
            uuid,
            reference: body.request.reference ?? null,
            priority: body.request.priority,
            source: requester.source,
            owner: requester.subject,
            mediaUrl: body.media.url || null,
            mediaHost: host,
            mediaContentType: body.media.content_type ?? null,
            options: body.options as unknown as Prisma.InputJsonValue,
            status: RequestStatus.QUEUED,
            history: [],
        };
    }

    private async visible(requester: Requester, uuid: string): Promise<Request> {
        const request = await this.prisma.request.findUnique({ where: { uuid } });

        if (!request || (!requester.seesAll && request.owner !== requester.subject)) throw ProblemError.notFound("Transcription");

        return request;
    }
}
