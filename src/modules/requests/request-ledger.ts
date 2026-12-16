import { Injectable } from "@nestjs/common";
import { EngineCallStatus, Prisma, ProcessType, RequestSource, RequestStage, RequestStatus, RequestWait, WindowStatus, type Request } from "@prisma/client";
import { activeClient, runTransaction } from "../../database/transaction-context";
import EngineCallKeys from "../engine/engine-call-keys";
import { EventOutbox } from "../events/event-outbox";
import { ProcessQueueService } from "../queue/process-queue.service";
import FailureSides from "./failure-sides";
import QueuePriority from "./queue-priority";
import type { DetectedLanguageBody, RequestReferenceBody, TranscriptLanguageBody } from "../../types/events/event.types";
import type { FailureInput } from "../../types/requests/failure.types";
import type { GivenMedium, HistoryReason, RequestProgress } from "../../types/requests/request-progress.types";
import type { RequestPlan, RequestWork } from "../../types/requests/request-ledger.types";
import type { SkipReason } from "../../types/transcription/skip-reason.types";
import type { TranscribedWindow } from "../../types/engine/engine.types";

/** The statuses of a request that is still being worked on. */
export const ACTIVE_STATUSES: readonly RequestStatus[] = [
    RequestStatus.QUEUED,
    RequestStatus.AWAITING_MEDIA,
    RequestStatus.PREPARING,
    RequestStatus.PREPARED,
    RequestStatus.TRANSCRIBING,
    RequestStatus.ASSEMBLING,
];

/** The statuses of a request let into the pipeline: its turn came and the engine has work for it, or will. */
export const PIPELINE_STATUSES: readonly RequestStatus[] = [
    RequestStatus.AWAITING_MEDIA,
    RequestStatus.PREPARING,
    RequestStatus.PREPARED,
    RequestStatus.TRANSCRIBING,
];

/** The statuses of a request let in and not transcribing yet: the prepared reserve ahead of the slots. */
export const RESERVE_STATUSES: readonly RequestStatus[] = [
    RequestStatus.AWAITING_MEDIA,
    RequestStatus.PREPARING,
    RequestStatus.PREPARED,
];

/** The statuses of a request whose windows are being transcribed. */
const WINDOW_STATUSES: readonly RequestStatus[] = [RequestStatus.PREPARED, RequestStatus.TRANSCRIBING];

/** What a request does when nothing is said: being worked on, waiting for nothing. */
const BUSY: RequestProgress = { stage: null, waitingFor: null };

/**
 * The only place that writes the status of a request and what it is doing
 * within it (`stage`, `waiting_for`, its windows running). Every move is
 * conditional on the status the caller saw, appends a step to the history of
 * the request and runs in the transaction of the caller, so that a status,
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
     * A step of the history, stamped now.
     *
     * @param status - The status reached.
     * @param reason - Why, when it matters.
     * @returns The step.
     */
    public static step(status: RequestStatus, reason?: HistoryReason): Prisma.InputJsonObject {
        return { status: status.toLowerCase(), at: new Date().toISOString(), ...(reason ? { reason } : {}) };
    }

    /**
     * Creates the requests accepted now, queued for their turn, and queues
     * their plans: one insert for the requests and one per priority for the
     * plans. A request whose `uuid` exists already is left as it is.
     *
     * @param rows - The requests, without their status.
     * @returns The requests created.
     */
    public async open(rows: readonly Prisma.RequestCreateManyInput[]): Promise<Pick<Request, "uuid" | "source" | "priority" | "status">[]> {
        if (rows.length === 0) return [];

        return await runTransaction(async () => {
            const created = await activeClient().request.createManyAndReturn({
                data: rows.map((row) => ({ ...row, status: RequestStatus.QUEUED, stage: null, waitingFor: RequestWait.pipeline, history: [RequestLedger.step(RequestStatus.QUEUED)] })),
                skipDuplicates: true,
                select: { uuid: true, source: true, priority: true, status: true },
            });

            await this.queuePlans(created);

            return created;
        });
    }

    /**
     * Creates requests that end at once because of their failure, and
     * publishes `transcription_failed` for each one created. A request whose
     * `uuid` exists already is left as it is.
     *
     * @param rows - The requests, with why each one ends.
     * @returns How many were created.
     */
    public async openFailed(rows: readonly { row: Prisma.RequestCreateManyInput; failure: FailureInput }[]): Promise<number> {
        if (rows.length === 0) return 0;

        return await runTransaction(async () => {
            const failures = new Map(rows.map(({ row, failure }) => [row.uuid, { ...failure, side: FailureSides.of(failure.reason_code) }]));
            const created = await activeClient().request.createManyAndReturn({
                data: rows.map(({ row, failure }) => ({
                    ...row,
                    mediaUrl: null,
                    status: FailureSides.statusOf(failure.reason_code),
                    stage: null,
                    waitingFor: null,
                    failure: failures.get(row.uuid) as unknown as Prisma.InputJsonValue,
                    finishedAt: new Date(),
                    history: [RequestLedger.step(FailureSides.statusOf(failure.reason_code), failure.reason_code)],
                })),
                skipDuplicates: true,
                select: { uuid: true, reference: true },
            });

            await this.outbox.record(created.map((one) => ({ name: "transcription_failed" as const, body: { request: RequestLedger.referenceOf(one), failure: failures.get(one.uuid)! } })));

            return created.length;
        });
    }

    /**
     * Cancels requests. A request still being worked on is canceled: its
     * address, its windows and its queued jobs go, its calls to the engine are
     * closed, its medium is released and `transcription_canceled` is published.
     * A request that already ended (completed, rejected, failed, canceled) is
     * left as it is, with its result: whoever wants another one asks again. A
     * request not known yet is created canceled, so that its order, when it
     * arrives, creates no work; unless its `uuid` belonged to a request past
     * its retention.
     *
     * Raw SQL for efficiency: one statement cancels every request still being
     * worked on and appends the step to its history.
     *
     * @param uuids - The requests.
     * @param owner - Who creates the requests not known yet.
     * @returns The requests canceled now.
     */
    public async cancel(uuids: readonly string[], owner: { subject: string; source: RequestSource }): Promise<string[]> {
        const unique = [...new Set(uuids)];

        if (unique.length === 0) return [];

        return await runTransaction(async () => {
            const known = new Set((await activeClient().request.findMany({ where: { uuid: { in: unique } }, select: { uuid: true } })).map((one) => one.uuid));
            const retired = new Set((await activeClient().requestTombstone.findMany({ where: { uuid: { in: unique.filter((uuid) => !known.has(uuid)) } }, select: { uuid: true } })).map((one) => one.uuid));
            const step = RequestLedger.stepSql(RequestStatus.CANCELED, "canceled");

            const canceled = known.size === 0 ? [] : await activeClient().$queryRaw<RequestWork[]>(Prisma.sql`
                UPDATE "transcription"."request"
                SET "status" = 'CANCELED'::"transcription"."RequestStatus",
                    "stage" = NULL,
                    "waiting_for" = NULL,
                    "windows_running" = 0,
                    "media_url" = NULL,
                    "finished_at" = now(),
                    "updated_at" = now(),
                    "history" = "history" || ${step}
                WHERE "uuid" = ANY(${[...known]}::uuid[]) AND "status" IN (${RequestLedger.statusList(ACTIVE_STATUSES)})
                RETURNING "uuid"::text AS "uuid", "reference", "media_id" AS "mediaId", "windows_total" AS "windowsTotal"`);

            await this.closeWork(canceled, "request_canceled");
            await this.outbox.record(canceled.map((one) => ({ name: "transcription_canceled" as const, body: { request: RequestLedger.referenceOf(one) } })));

            const arriving = unique.filter((uuid) => !known.has(uuid) && !retired.has(uuid));
            const created = arriving.length === 0 ? [] : await activeClient().request.createManyAndReturn({
                data: arriving.map((uuid) => ({
                    uuid,
                    source: owner.source,
                    owner: owner.subject,
                    mediaHost: "",
                    options: {},
                    status: RequestStatus.CANCELED,
                    finishedAt: new Date(),
                    history: [RequestLedger.step(RequestStatus.CANCELED, "canceled_before_arrival")],
                })),
                skipDuplicates: true,
                select: { uuid: true, reference: true },
            });

            await this.outbox.record(created.map((one) => ({ name: "transcription_canceled" as const, body: { request: RequestLedger.referenceOf(one) } })));

            return [...canceled.map((one) => one.uuid), ...created.map((one) => one.uuid)];
        });
    }

    /**
     * Moves a request to a status, only if it is in one of the statuses given.
     *
     * Raw SQL so that the step is appended to the history in the same
     * statement that checks the status; Prisma cannot append to a JSON array.
     *
     * @param uuid - The request.
     * @param from - The statuses it may be in.
     * @param to - The status it moves to.
     * @param data - Other columns to write with the move.
     * @param reason - Why, kept in the history.
     * @returns The request after the move, or `null` when it was not in any of `from`.
     */
    public async move(uuid: string, from: readonly RequestStatus[], to: RequestStatus, data: Prisma.RequestUpdateInput = {}, reason?: HistoryReason): Promise<Request | null> {
        return await runTransaction(async () => {
            const moved = await activeClient().$executeRaw(Prisma.sql`
                UPDATE "transcription"."request"
                SET "status" = ${to}::"transcription"."RequestStatus",
                    "history" = "history" || ${RequestLedger.stepSql(to, reason)},
                    "updated_at" = now()
                WHERE "uuid" = ${uuid}::uuid
                  AND "status" IN (${RequestLedger.statusList(from)})`);

            if (moved === 0) return null;

            return await activeClient().request.update({ where: { uuid }, data: { stage: null, waitingFor: null, ...data } });
        });
    }

    /**
     * Writes what a request is doing within its status, if it is still in one
     * of the statuses given.
     *
     * @param uuid - The request.
     * @param statuses - The statuses it may be in.
     * @param progress - Its step and what it waits for.
     * @returns Whether it was in one of them.
     */
    public async note(uuid: string, statuses: readonly RequestStatus[], progress: RequestProgress): Promise<boolean> {
        const { count } = await activeClient().request.updateMany({ where: { uuid, status: { in: [...statuses] } }, data: progress });

        return count > 0;
    }

    /**
     * Asks the requester for the medium of a request whose turn has come, and
     * publishes `media_requested`.
     *
     * @param request - The request, queued without an address.
     * @returns Whether it was asked now.
     */
    public async askForMedium(request: Request): Promise<boolean> {
        return await runTransaction(async () => {
            const moved = await this.move(request.uuid, [RequestStatus.QUEUED], RequestStatus.AWAITING_MEDIA, {
                mediaRequestedAt: new Date(),
                mediaRequests: { increment: 1 },
                waitingFor: RequestWait.requester,
            }, "media_requested");

            if (!moved) return false;

            await this.outbox.record([{ name: "media_requested", body: { request: RequestLedger.referenceOf(moved), attempt: moved.mediaRequests } }]);

            return true;
        });
    }

    /**
     * Asks again for a medium not given in time, if the request still waits
     * for it and nobody asked meanwhile.
     *
     * @param request - The request, as the sweep read it.
     * @param now - When it is asked.
     * @returns Whether it was asked now.
     */
    public async askAgainForMedium(request: Request, now: Date): Promise<boolean> {
        return await runTransaction(async () => {
            const { count } = await activeClient().request.updateMany({
                where: { uuid: request.uuid, status: request.status, mediaUrl: null, mediaRequests: request.mediaRequests },
                data: { mediaRequestedAt: now, mediaRequests: { increment: 1 } },
            });

            if (count === 0) return false;

            await this.outbox.record([{ name: "media_requested", body: { request: RequestLedger.referenceOf(request), attempt: request.mediaRequests + 1 } }]);

            return true;
        });
    }

    /**
     * Asks for a new address after the one given stopped opening the medium.
     * A request being prepared goes back to waiting for its medium; one whose
     * windows are being transcribed keeps them and only drops the address, so
     * that its windows wait for the new one.
     *
     * @param request - The request, as the job read it.
     */
    public async renewMedium(request: Request): Promise<void> {
        await runTransaction(async () => {
            const data = { mediaUrl: null, mediaRequestedAt: new Date(), mediaRequests: { increment: 1 } };
            let attempt: number | null;

            if (request.status === RequestStatus.PREPARING) {
                const moved = await this.move(request.uuid, [RequestStatus.PREPARING], RequestStatus.AWAITING_MEDIA, { ...data, waitingFor: RequestWait.requester }, "media_expired");

                attempt = moved?.mediaRequests ?? null;
            } else {
                const { count } = await activeClient().request.updateMany({
                    where: { uuid: request.uuid, status: { in: [...WINDOW_STATUSES] }, mediaUrl: request.mediaUrl },
                    data: { ...data, stage: null, waitingFor: RequestWait.requester },
                });

                attempt = count === 1 ? request.mediaRequests + 1 : null;
            }

            if (attempt !== null) await this.outbox.record([{ name: "media_requested", body: { request: RequestLedger.referenceOf(request), attempt } }]);
        });
    }

    /**
     * Takes the addresses given with `provide_media`. A request waiting for its
     * medium is let into the preparation, ahead of the plans of its priority
     * still waiting for their turn; one whose windows wait for a new address
     * takes it and its windows are woken. Any other request is left as it is.
     * Two statements for the whole batch.
     *
     * Raw SQL for efficiency: one statement writes a different address on each
     * request and appends the step to its history.
     *
     * @param media - The addresses, checked; the last one wins for a request given twice.
     * @returns How many requests took their address.
     */
    public async giveMedia(media: readonly GivenMedium[]): Promise<number> {
        const unique = [...new Map(media.map((one) => [one.uuid, one])).values()];

        if (unique.length === 0) return 0;

        return await runTransaction(async () => {
            const values = Prisma.sql`unnest(${unique.map((one) => one.uuid)}::uuid[], ${unique.map((one) => one.url)}::text[], ${unique.map((one) => one.host)}::text[], ${unique.map((one) => one.contentType)}::text[]) AS m("uuid", "url", "host", "content_type")`;
            const waiting = await activeClient().$queryRaw<Pick<Request, "uuid" | "source" | "priority" | "status">[]>(Prisma.sql`
                UPDATE "transcription"."request" r
                SET "status" = 'PREPARING'::"transcription"."RequestStatus",
                    "stage" = 'waiting_lane'::"transcription"."RequestStage",
                    "waiting_for" = 'engine_lane'::"transcription"."RequestWait",
                    "media_url" = m."url",
                    "media_host" = m."host",
                    "media_content_type" = COALESCE(m."content_type", r."media_content_type"),
                    "history" = r."history" || ${RequestLedger.stepSql(RequestStatus.PREPARING, "media_provided")},
                    "updated_at" = now()
                FROM ${values}
                WHERE r."uuid" = m."uuid" AND r."status" = 'AWAITING_MEDIA'
                RETURNING r."uuid"::text AS "uuid", r."source", r."priority", r."status"`);
            const transcribing = await activeClient().$queryRaw<{ uuid: string; windowsTotal: number }[]>(Prisma.sql`
                UPDATE "transcription"."request" r
                SET "media_url" = m."url",
                    "media_host" = m."host",
                    "media_content_type" = COALESCE(m."content_type", r."media_content_type"),
                    "waiting_for" = CASE WHEN r."windows_running" > 0 THEN NULL ELSE 'window_slot'::"transcription"."RequestWait" END,
                    "updated_at" = now()
                FROM ${values}
                WHERE r."uuid" = m."uuid" AND r."status" IN ('PREPARED', 'TRANSCRIBING') AND r."media_url" IS NULL
                RETURNING r."uuid"::text AS "uuid", r."windows_total" AS "windowsTotal"`);

            await this.queuePlans(waiting);
            await this.queue.wake(ProcessType.TRANSCRIPTION_PLAN, waiting.map((one) => ({ requestUuid: one.uuid })));
            await this.queue.wake(ProcessType.TRANSCRIPTION_WINDOW, transcribing.flatMap((one) => Array.from({ length: one.windowsTotal }, (_, index) => ({ requestUuid: one.uuid, index }))));

            return waiting.length + transcribing.length;
        });
    }

    /**
     * Lets a request into the preparation of its medium, or keeps it there:
     * its plan holds its job and waits for a lane of the engine.
     *
     * @param request - The request, queued or being prepared.
     * @returns Whether it is being prepared.
     */
    public async startPreparing(request: Request): Promise<boolean> {
        const lane: RequestProgress = { stage: RequestStage.waiting_lane, waitingFor: RequestWait.engine_lane };

        if (request.status === RequestStatus.QUEUED) return await this.move(request.uuid, [RequestStatus.QUEUED], RequestStatus.PREPARING, lane) !== null;

        return await this.note(request.uuid, [RequestStatus.PREPARING], lane);
    }

    /**
     * Notes that the engine started reading the medium of a request: for its
     * preparation, or again after it lost it. Counts the attempt.
     *
     * @param uuid - The request.
     * @param again - Whether the medium was read already and lost.
     * @returns Whether the request is still being worked on.
     */
    public async readingStarted(uuid: string, again: boolean): Promise<boolean> {
        const { count } = await activeClient().request.updateMany({
            where: { uuid, status: { in: again ? [...WINDOW_STATUSES] : [RequestStatus.PREPARING] } },
            data: { stage: again ? RequestStage.reading_again : RequestStage.reading, waitingFor: null, mediaAttempt: { increment: 1 } },
        });

        return count > 0;
    }

    /**
     * Keeps the medium a request was prepared with and its windows: the
     * request moves to `PREPARED` with its windows queued, or straight to
     * `ASSEMBLING` when its medium has no speech; `language_detected` is
     * published when a language was found. A request that is no longer being
     * prepared keeps nothing, and its medium is released.
     *
     * @param request - The request, as the plan read it.
     * @param plan - What the preparation found.
     * @returns Whether the request took it.
     */
    public async prepared(request: Request, plan: RequestPlan): Promise<boolean> {
        const priority = QueuePriority.of(request);

        return await runTransaction(async () => {
            const to = plan.windows.length > 0 ? RequestStatus.PREPARED : RequestStatus.ASSEMBLING;
            const moved = await this.move(request.uuid, [RequestStatus.PREPARING], to, {
                mediaId: plan.medium.media_id,
                durationMs: plan.medium.duration_ms,
                speechMs: plan.medium.speech_ms,
                language: plan.main,
                languages: plan.languages as unknown as Prisma.InputJsonValue,
                windowsTotal: plan.windows.length,
                windowsDone: 0,
                windowsRunning: 0,
                waitingFor: plan.windows.length > 0 ? RequestWait.window_slot : null,
            });

            if (!moved) {
                await this.queue.enqueue(ProcessType.MEDIA_RELEASE, { mediaId: plan.medium.media_id });

                return false;
            }

            await activeClient().mediaWindow.createMany({
                data: plan.windows.map((window) => ({
                    requestUuid: request.uuid,
                    index: window.index,
                    startMs: window.start_ms,
                    endMs: window.end_ms,
                    regions: window.regions as unknown as Prisma.InputJsonValue,
                })),
            });

            if (plan.windows.length > 0) {
                await this.queue.enqueueMany(ProcessType.TRANSCRIPTION_WINDOW, plan.windows.map((window) => ({ requestUuid: request.uuid, index: window.index })), { priority });
            } else {
                await this.queue.enqueue(ProcessType.TRANSCRIPTION_ASSEMBLY, { requestUuid: request.uuid }, { priority });
            }

            if (plan.main) {
                const detected: DetectedLanguageBody[] = plan.languages.map(({ transcribed: _transcribed, ...rest }: TranscriptLanguageBody) => rest);

                await this.outbox.record([{ name: "language_detected", body: { request: RequestLedger.referenceOf(request), language: plan.main, languages: detected } }]);
            }

            return true;
        });
    }

    /**
     * Notes that the call of a window to the engine starts: the window runs,
     * the request is transcribing (the first window moves it there, sets when
     * it started and publishes `transcription_started`) and waits for nothing.
     *
     * @param uuid - The request.
     * @param index - The window.
     * @returns Whether the request is still being transcribed.
     */
    public async windowStarted(uuid: string, index: number): Promise<boolean> {
        return await runTransaction(async () => {
            await activeClient().mediaWindow.updateMany({ where: { requestUuid: uuid, index, status: WindowStatus.PENDING }, data: { status: WindowStatus.RUNNING } });

            const first = await this.move(uuid, [RequestStatus.PREPARED], RequestStatus.TRANSCRIBING, { startedAt: new Date() });

            if (first) {
                await this.outbox.record([{
                    name: "transcription_started",
                    body: {
                        request: RequestLedger.referenceOf(first),
                        transcription: { duration_seconds: (first.durationMs ?? 0) / 1000, speech_seconds: (first.speechMs ?? 0) / 1000, windows_total: first.windowsTotal },
                    },
                }]);
            }

            return await this.countWindows(uuid, [RequestStatus.TRANSCRIBING], { stage: null, waitingFor: RequestWait.window_slot });
        });
    }

    /**
     * Notes that the call of a window ended without its words: the window
     * waits again and the request says why, unless another of its windows runs.
     *
     * @param uuid - The request.
     * @param index - The window.
     * @param progress - What the request waits for while no window runs.
     */
    public async windowStopped(uuid: string, index: number, progress: RequestProgress): Promise<void> {
        await runTransaction(async () => {
            await activeClient().mediaWindow.updateMany({ where: { requestUuid: uuid, index, status: WindowStatus.RUNNING }, data: { status: WindowStatus.PENDING } });
            await this.countWindows(uuid, WINDOW_STATUSES, progress);
        });
    }

    /**
     * Keeps the words of a window. The last window to finish moves the request
     * to `ASSEMBLING` and queues its assembly in the same transaction.
     *
     * @param request - The request.
     * @param index - The window.
     * @param result - What the engine answered.
     * @param computeMs - How long it took.
     */
    public async windowDone(request: Request, index: number, result: TranscribedWindow, computeMs: number): Promise<void> {
        await runTransaction(async () => {
            const { count } = await activeClient().mediaWindow.updateMany({
                where: { requestUuid: request.uuid, index, status: { in: [WindowStatus.PENDING, WindowStatus.RUNNING] } },
                data: {
                    status: WindowStatus.DONE,
                    words: result.words as unknown as Prisma.InputJsonValue,
                    models: result.models as unknown as Prisma.InputJsonValue,
                    review: (result.review ?? []) as unknown as Prisma.InputJsonValue,
                    computeMs,
                    doneAt: new Date(),
                },
            });

            if (count === 0) return;

            const [counted] = await activeClient().$queryRaw<{ windowsDone: number; windowsTotal: number }[]>(Prisma.sql`
                UPDATE "transcription"."request"
                SET "windows_done" = "windows_done" + 1, "updated_at" = now()
                WHERE "uuid" = ${request.uuid}::uuid AND "status" IN (${RequestLedger.statusList(WINDOW_STATUSES)})
                RETURNING "windows_done" AS "windowsDone", "windows_total" AS "windowsTotal"`);

            if (!counted) return;

            if (counted.windowsDone < counted.windowsTotal) {
                await this.countWindows(request.uuid, WINDOW_STATUSES, { stage: null, waitingFor: RequestWait.window_slot });

                return;
            }

            const assembling = await this.move(request.uuid, WINDOW_STATUSES, RequestStatus.ASSEMBLING, { windowsRunning: 0 });

            if (assembling) await this.queue.enqueue(ProcessType.TRANSCRIPTION_ASSEMBLY, { requestUuid: request.uuid }, { priority: QueuePriority.of(request) });
        });
    }

    /**
     * Keeps the medium read again after the engine lost it, unless another
     * window already did the same: then the new one is released and the other
     * is used. A medium read for a request that ended is released.
     *
     * @param request - The request, as the window read it.
     * @param mediaId - The medium read again.
     * @returns The medium to use, or null when the request ended.
     */
    public async replaceMedium(request: Request, mediaId: string): Promise<string | null> {
        return await runTransaction(async () => {
            const { count } = await activeClient().request.updateMany({
                where: { uuid: request.uuid, mediaId: request.mediaId, status: { in: [...WINDOW_STATUSES] } },
                data: { mediaId, stage: null },
            });

            if (count === 1) return mediaId;

            await this.queue.enqueue(ProcessType.MEDIA_RELEASE, { mediaId });

            const current = await activeClient().request.findUnique({ where: { uuid: request.uuid }, select: { mediaId: true, status: true } });

            return current && WINDOW_STATUSES.includes(current.status) ? current.mediaId : null;
        });
    }

    /**
     * Ends a request that is still being worked on because of a failure: it is
     * `REJECTED` when only its requester can do something about it, `FAILED`
     * otherwise. Forgets the address of its medium and its windows, closes its
     * work, releases its medium and publishes `transcription_failed`.
     *
     * @param uuid - The request.
     * @param failure - Why, as the event tells it.
     * @param prepared - A medium prepared for it that it does not keep, to release whatever happens.
     * @returns Whether the request was still being worked on.
     */
    public async fail(uuid: string, failure: FailureInput, prepared?: string): Promise<boolean> {
        return await runTransaction(async () => {
            const told = { ...failure, side: FailureSides.of(failure.reason_code) };
            const failed = await this.move(uuid, ACTIVE_STATUSES, FailureSides.statusOf(failure.reason_code), {
                failure: told as unknown as Prisma.InputJsonValue,
                mediaUrl: null,
                windowsRunning: 0,
                finishedAt: new Date(),
            }, failure.reason_code);

            if (prepared && prepared !== failed?.mediaId) await this.queue.enqueue(ProcessType.MEDIA_RELEASE, { mediaId: prepared });

            if (!failed) return false;

            await this.closeWork([failed], "request_failed");
            await this.outbox.record([{ name: "transcription_failed", body: { request: RequestLedger.referenceOf(failed), failure: told } }]);

            return true;
        });
    }

    /**
     * Closes what is left of requests that ended: their calls to the engine
     * still open turn `failed` (nothing will call them again), their windows
     * are deleted, their jobs not started yet are skipped and their media are
     * released.
     *
     * Raw SQL for efficiency: the jobs are found by their unique dedupe key,
     * and their details keep what they had, with why they were skipped.
     *
     * @param requests - The requests.
     * @param reason - Why their jobs are skipped.
     */
    public async closeWork(requests: readonly RequestWork[], reason: SkipReason): Promise<void> {
        if (requests.length === 0) return;

        const uuids = requests.map((one) => one.uuid);
        const windows = requests.flatMap((one) => Array.from({ length: one.windowsTotal }, (_, index) => ({ uuid: one.uuid, index })));
        const callKeys = [...uuids.map((uuid) => EngineCallKeys.prepare(uuid)), ...windows.map((one) => EngineCallKeys.transcribe(one.uuid, one.index))];
        const jobKeys = [
            ...uuids.flatMap((uuid) => [`${ProcessType.TRANSCRIPTION_PLAN}|${uuid}`, `${ProcessType.TRANSCRIPTION_ASSEMBLY}|${uuid}`]),
            ...windows.map((one) => `${ProcessType.TRANSCRIPTION_WINDOW}|${one.uuid}|${one.index}`),
        ];

        await activeClient().engineCall.updateMany({ where: { callKey: { in: callKeys }, status: { in: [EngineCallStatus.started, EngineCallStatus.retrying] } }, data: { status: EngineCallStatus.failed } });
        await activeClient().mediaWindow.deleteMany({ where: { requestUuid: { in: uuids } } });

        await activeClient().$executeRaw(Prisma.sql`
            UPDATE "operations"."process_queue"
            SET "status" = 'SKIPPED'::"operations"."ProcessStatus",
                "dedupe_key" = NULL,
                "details" = "details" || jsonb_build_object('skippedReason', ${reason}::text),
                "updated_at" = now()
            WHERE "dedupe_key" IN (${Prisma.join(jobKeys)}) AND "status" IN ('PENDING', 'RETRYING')`);

        const media = requests.map((one) => one.mediaId).filter((one): one is string => one !== null);

        if (media.length > 0) await this.queue.enqueueMany(ProcessType.MEDIA_RELEASE, media.map((mediaId) => ({ mediaId })));
    }

    /**
     * Counts the windows of a request that run and writes what it does: when
     * none runs, the step and wait given; otherwise, nothing to wait for.
     *
     * Raw SQL for correctness: the count is taken from the windows in the same
     * statement that writes it, so that two windows finishing together never
     * leave it wrong.
     *
     * @param uuid - The request.
     * @param statuses - The statuses it may be in.
     * @param idle - What it does while no window runs.
     * @returns Whether it was in one of the statuses.
     */
    private async countWindows(uuid: string, statuses: readonly RequestStatus[], idle: RequestProgress = BUSY): Promise<boolean> {
        const updated = await activeClient().$executeRaw(Prisma.sql`
            WITH "counted" AS (
                SELECT count(*)::int AS "running" FROM "transcription"."media_window"
                WHERE "request_uuid" = ${uuid}::uuid AND "status" = 'RUNNING'
            )
            UPDATE "transcription"."request" r
            SET "windows_running" = "counted"."running",
                "stage" = CASE WHEN "counted"."running" > 0 THEN NULL ELSE ${idle.stage}::"transcription"."RequestStage" END,
                "waiting_for" = CASE WHEN "counted"."running" > 0 THEN NULL ELSE ${idle.waitingFor}::"transcription"."RequestWait" END,
                "updated_at" = now()
            FROM "counted"
            WHERE r."uuid" = ${uuid}::uuid AND r."status" IN (${RequestLedger.statusList(statuses)})`);

        return updated > 0;
    }

    /**
     * Queues the plans of requests, one insert per priority.
     *
     * @param requests - The requests.
     */
    private async queuePlans(requests: readonly Pick<Request, "uuid" | "source" | "priority" | "status">[]): Promise<void> {
        const byPriority = new Map<number, { requestUuid: string }[]>();

        for (const request of requests) {
            const priority = QueuePriority.plan(request);

            byPriority.set(priority, [...(byPriority.get(priority) ?? []), { requestUuid: request.uuid }]);
        }

        for (const [priority, plans] of byPriority) await this.queue.enqueueMany(ProcessType.TRANSCRIPTION_PLAN, plans, { priority });
    }

    /**
     * A step of the history as SQL, stamped by the database.
     *
     * @param status - The status reached.
     * @param reason - Why, when it matters.
     * @returns A JSON array with the step, to append to the history.
     */
    private static stepSql(status: RequestStatus, reason?: HistoryReason): Prisma.Sql {
        const step = { status: status.toLowerCase(), ...(reason ? { reason } : {}) };

        return Prisma.sql`jsonb_build_array(${JSON.stringify(step)}::jsonb || jsonb_build_object('at', to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')))`;
    }

    /**
     * Statuses as a SQL list.
     *
     * @param statuses - The statuses.
     * @returns The list, for `IN (...)`.
     */
    private static statusList(statuses: readonly RequestStatus[]): Prisma.Sql {
        return Prisma.join(statuses.map((status) => Prisma.sql`${status}::"transcription"."RequestStatus"`));
    }
}
