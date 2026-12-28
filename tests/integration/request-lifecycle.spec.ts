import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { ConfigService } from "@nestjs/config";
import { ProcessStatus, ProcessType } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaService } from "../../src/database/prisma.service";
import { EventOutbox } from "../../src/modules/events/event-outbox";
import { MessageSigner } from "../../src/modules/events/security/message-signer";
import { OperationsService } from "../../src/modules/operations/operations.service";
import { OrderIntake } from "../../src/modules/orders/order-intake";
import { ProcessQueueService } from "../../src/modules/queue/process-queue.service";
import { RequestLedger } from "../../src/modules/requests/request-ledger";
import { RequestsService } from "../../src/modules/requests/requests.service";
import { AssemblyRunner } from "../../src/modules/transcription/assembly.runner";
import { FakeEngine } from "../support/fake-engine";
import { drainQueue } from "../support/queue-drain";
import { createTestApplication, outboxEvents, resetDatabase, writeKeys } from "../support/test-application";
import type { TestKey } from "../support/types/test-application.types";
import type { Json } from "../support/types/transcriptions.types";

const MEDIA = "https://media.example.org";

describe("the life of a request", () => {
    const engine = new FakeEngine();
    let app: NestFastifyApplication;
    let keys: Record<string, TestKey>;
    let prisma: PrismaService;

    const call = async (method: "GET" | "POST" | "DELETE", url: string, payload?: unknown) => {
        const response = await app.inject({ method, url, headers: { ...keys.writer!.header, ...(payload === undefined ? {} : { "content-type": "application/json" }) }, ...(payload === undefined ? {} : { payload: JSON.stringify(payload) }) });

        return { status: response.statusCode, json: (response.body ? JSON.parse(response.body) : null) as Json };
    };
    const ask = async (path: string, extra: Json = {}) => (await call("POST", "/v1/transcriptions", { media: { url: `${MEDIA}${path}` }, ...extra })).json;
    const order = (uuid: string, media: Json = {}) => ({ uuid: randomUUID(), fired_at: new Date().toISOString(), request: { uuid, reference: "example-100007", priority: "normal" as const }, media, options: { languages: [], word_timestamps: false, segmentation: {} } });
    const intake = async (rows: { name: string; order: Json; attempts?: number }[]) => {
        for (const row of rows) {
            await prisma.processQueue.create({ data: { type: ProcessType.ORDER_INTAKE, status: ProcessStatus.PENDING, priority: 10, attempts: row.attempts ?? 0, dedupeKey: `ORDER_INTAKE|${randomUUID()}`, details: { orderUuid: randomUUID(), name: row.name, order: row.order }, availableAt: new Date(Date.now() - 60_000) } });
        }
    };

    beforeAll(async () => {
        await engine.start();
        keys = await writeKeys([{ id: "writer", scopes: ["transcriptions:read", "transcriptions:write"] }]);
        app = await createTestApplication();
        prisma = app.get(PrismaService);
    });

    afterAll(async () => {
        await app.close();
        await engine.stop();
    });

    beforeEach(async () => {
        await resetDatabase(app);
        engine.reset();
    });

    it("tells at every step what the request is doing and what it waits for", async () => {
        engine.scenarios.set("/steps.mp4", FakeEngine.medium([["es", 1000, 20_000]]));

        const created = await ask("/steps.mp4");
        const seen: Json[] = [];

        expect(created).toMatchObject({ status: "queued", stage: null, waiting_for: "pipeline", windows: { total: 0, done: 0, running: 0 }, media: { attempt: 0, requests: 0 } });

        engine.hold = async () => {
            seen.push({
                request: (await call("GET", `/v1/transcriptions/${created.uuid}`)).json,
                windows: await prisma.mediaWindow.findMany({ select: { status: true } }),
                calls: await prisma.engineCall.findMany({ select: { callKey: true, status: true } }),
            });
        };
        await drainQueue(app, [ProcessType.TRANSCRIPTION_PLAN]);

        expect(seen[0]).toMatchObject({ request: { status: "preparing", stage: "reading", waiting_for: null, media: { attempt: 1 } }, calls: [{ callKey: `prepare:${created.uuid}`, status: "started" }] });
        expect((await call("GET", `/v1/transcriptions/${created.uuid}`)).json).toMatchObject({ status: "prepared", stage: null, waiting_for: "window_slot", windows: { total: 1, done: 0, running: 0 } });

        await drainQueue(app, [ProcessType.TRANSCRIPTION_WINDOW]);

        expect(seen[1]).toMatchObject({ request: { status: "transcribing", waiting_for: null, windows: { running: 1, done: 0 } }, windows: [{ status: "RUNNING" }] });
        expect(seen[1]!.calls).toContainEqual({ callKey: `transcribe:${created.uuid}:0`, status: "started" });
        expect((await call("GET", `/v1/transcriptions/${created.uuid}`)).json).toMatchObject({ status: "assembling", windows: { done: 1, running: 0 } });
        expect(await prisma.processQueue.count({ where: { type: ProcessType.TRANSCRIPTION_ASSEMBLY } })).toBe(1);

        await drainQueue(app);

        expect((await call("GET", `/v1/transcriptions/${created.uuid}`)).json.history.map((step: Json) => step.status)).toEqual(["queued", "preparing", "prepared", "transcribing", "assembling", "completed"]);
    });

    it("releases a medium prepared for a request canceled meanwhile, also when none of its languages has a model", async () => {
        engine.scenarios.set("/basque.mp4", FakeEngine.medium([["eu", 0, 30_000]]));

        const created = await ask("/basque.mp4");

        engine.hold = async () => {
            await call("DELETE", `/v1/transcriptions/${created.uuid}`);
        };
        await drainQueue(app);

        expect(await prisma.request.findUniqueOrThrow({ where: { uuid: created.uuid } })).toMatchObject({ status: "CANCELED", mediaId: null });
        expect(await prisma.processQueue.count({ where: { type: ProcessType.MEDIA_RELEASE, status: ProcessStatus.COMPLETED } })).toBe(1);
        expect(engine.mediaKept()).toBe(0);
        expect((await outboxEvents(app)).map((event) => event.name)).toEqual(["transcription_canceled"]);
    });

    it("releases a medium read again for a request canceled meanwhile", async () => {
        engine.scenarios.set("/again.mp4", FakeEngine.medium([["es", 0, 10_000]]));

        const created = await ask("/again.mp4");

        await drainQueue(app, [ProcessType.TRANSCRIPTION_PLAN]);
        engine.forgetMedia();
        engine.hold = async (held) => {
            if (held.path === "/engine/v1/media") await call("DELETE", `/v1/transcriptions/${created.uuid}`);
        };

        const outcomes = await drainQueue(app);

        expect(outcomes.find((one) => one.type === ProcessType.TRANSCRIPTION_WINDOW)).toMatchObject({ result: "skipped", reason: "request_canceled" });
        expect(engine.mediaKept()).toBe(0);
    });

    it("waits for an operator, without failing the request nor spending attempts, while the engine refuses the token", async () => {
        engine.scenarios.set("/token.mp4", FakeEngine.medium([["es", 0, 10_000]]));
        engine.refused = 2;

        const created = await ask("/token.mp4");
        const outcomes = await drainQueue(app, [ProcessType.TRANSCRIPTION_PLAN]);

        expect(outcomes[0]).toMatchObject({ result: "notYet", reason: "engine_unauthorized", retryAfterMs: 60_000 });
        expect(await prisma.request.findUniqueOrThrow({ where: { uuid: created.uuid } })).toMatchObject({ status: "PREPARING", stage: "waiting_lane", waitingFor: "operator" });
        expect((await outboxEvents(app)).map((event) => [event.name, (event.payload.notification as Json | undefined)?.kind])).toEqual([["notification_generated", "engine_unauthorized"]]);
        expect(await prisma.engineCall.count()).toBe(0);
    });

    it("fails once, as a fault of the service, a result that does not fit in the events", async () => {
        engine.scenarios.set("/big.mp4", FakeEngine.medium([["es", 0, 3000]]));

        const created = await ask("/big.mp4");

        await drainQueue(app, [ProcessType.TRANSCRIPTION_PLAN, ProcessType.TRANSCRIPTION_WINDOW]);

        const config = app.get(ConfigService);
        const small = new ConfigService({ ...Object.fromEntries(["SEGMENT_MAX_CHARS", "SEGMENT_MAX_SECONDS", "RESULT_RETENTION_HOURS"].map((name) => [name, config.getOrThrow(name)])), EVENT_MAX_BYTES: 300, EVENTS_ENABLED: true, EVENT_NAMESPACE: "transcription" });
        const assembly = new AssemblyRunner(small, prisma, app.get(RequestLedger), new EventOutbox(small, app.get(MessageSigner)), app.get(ProcessQueueService));
        const job = await prisma.processQueue.findFirstOrThrow({ where: { type: ProcessType.TRANSCRIPTION_ASSEMBLY } });

        expect(await assembly.run(job)).toMatchObject({ result: "skipped", reason: "request_failed" });
        expect(await prisma.request.findUniqueOrThrow({ where: { uuid: created.uuid } })).toMatchObject({ status: "FAILED", failure: { reason_code: "event_too_large", retryable: false, side: "service" } });
        expect((await outboxEvents(app)).filter((event) => event.name === "transcription_failed")).toHaveLength(1);
    });

    it("keeps a tombstone of a request past its retention, so that its request.uuid transcribes nothing again", async () => {
        const uuid = "3f0e1d2c-4b5a-4968-8776-655443322110";
        const old = new Date(Date.now() - 400 * 86_400_000);

        await prisma.request.create({ data: { uuid, source: "order", owner: "order", mediaHost: "media.example.org", options: {}, status: "COMPLETED", history: [], finishedAt: old } });
        await prisma.processQueue.create({ data: { type: ProcessType.RETENTION_CLEANUP, status: ProcessStatus.PENDING, details: { target: "request" } } });
        await drainQueue(app, [ProcessType.RETENTION_CLEANUP]);

        expect(await prisma.request.count()).toBe(0);
        expect(await prisma.requestTombstone.findUniqueOrThrow({ where: { uuid } })).toMatchObject({ owner: "order", status: "COMPLETED" });

        await app.get(RequestsService).submitOrders([order(uuid, { url: `${MEDIA}/again.mp4` })]);
        await app.get(RequestsService).cancelOrders([uuid]);

        expect(await prisma.request.count()).toBe(0);
        expect(await prisma.processQueue.count({ where: { type: ProcessType.TRANSCRIPTION_PLAN } })).toBe(0);
        expect(await outboxEvents(app)).toEqual([]);

        const repeated = await call("POST", "/v1/transcriptions", { request: { uuid }, media: { url: `${MEDIA}/again.mp4` } });

        expect([repeated.status, repeated.json.code]).toEqual([409, "request_uuid_expired"]);
    });

    it("applies the other orders of a batch when one fails, and counts the attempt on the row of that order alone", async () => {
        const good = randomUUID();
        const broken = randomUUID();
        const later = randomUUID();

        await intake([
            { name: "transcribe_media", order: order(good, { url: `${MEDIA}/good.mp4` }) },
            { name: "transcribe_media", order: { ...order(broken), media: null } },
            { name: "cancel_transcription", order: { uuid: randomUUID(), fired_at: new Date().toISOString(), request: { uuid: later } } },
        ]);

        const outcomes = await drainQueue(app, [ProcessType.ORDER_INTAKE]);
        const rows = await prisma.processQueue.findMany({ where: { type: ProcessType.ORDER_INTAKE }, orderBy: { id: "asc" } });

        expect(outcomes).toEqual([expect.objectContaining({ result: "succeeded", reason: "2 orders applied" })]);
        expect(await prisma.request.findUniqueOrThrow({ where: { uuid: good } })).toMatchObject({ status: "QUEUED" });
        expect(await prisma.request.findUniqueOrThrow({ where: { uuid: later } })).toMatchObject({ status: "CANCELED" });
        expect(rows.map((row) => [row.status, row.attempts, row.dedupeKey === null])).toEqual([["COMPLETED", 1, true], ["RETRYING", 1, false], ["COMPLETED", 1, true]]);
        expect(rows[1]!.lastError).toContain("TypeError");
        expect(rows[1]!.availableAt.getTime()).toBeGreaterThan(rows[1]!.createdAt.getTime() - 30_000);
    });

    it("fails the request of an order out of attempts with transcription_failed", async () => {
        const good = randomUUID();
        const broken = randomUUID();

        await intake([
            { name: "transcribe_media", order: order(good, { url: `${MEDIA}/good.mp4` }) },
            { name: "transcribe_media", order: { ...order(broken), media: null }, attempts: 9 },
        ]);
        await drainQueue(app, [ProcessType.ORDER_INTAKE]);

        const failed = await prisma.processQueue.findFirstOrThrow({ where: { type: ProcessType.ORDER_INTAKE, attempts: 10 } });
        const events = await outboxEvents(app);

        expect(failed).toMatchObject({ status: "FAILED", dedupeKey: null });
        expect(events.map((event) => event.name)).toEqual(["transcription_failed", "notification_generated"]);
        expect(events[0]!.payload).toMatchObject({ request: { uuid: broken, reference: "example-100007" }, failure: { reason_code: "retries_exhausted", side: "service", attempts: 10 } });
        expect(events[1]!.payload).toMatchObject({ notification: { kind: "transcription_job_failed", details: { job_type: "ORDER_INTAKE", order: "transcribe_media", request_uuid: broken } } });
    });

    it("takes the media of a batch with one read and two writes, and rejects the request whose address may not be read", async () => {
        const first = randomUUID();
        const second = randomUUID();
        const refused = randomUUID();
        const requests = app.get(RequestsService);

        await requests.submitOrders([order(first), order(second), order(refused)]);
        await drainQueue(app, [ProcessType.TRANSCRIPTION_PLAN]);

        expect(await prisma.request.count({ where: { status: "AWAITING_MEDIA" } })).toBe(3);

        const provide = (uuid: string, url: string) => ({ uuid: randomUUID(), fired_at: new Date().toISOString(), request: { uuid }, media: { url } });

        expect(await requests.provideMedia([provide(first, `${MEDIA}/1.mp4`), provide(second, `${MEDIA}/2.mp4`), provide(refused, "https://media.example.net/3.mp4")])).toBe(2);
        expect(await prisma.request.findMany({ where: { uuid: { in: [first, second] } }, select: { status: true, mediaUrl: true }, orderBy: { mediaUrl: "asc" } })).toEqual([{ status: "PREPARING", mediaUrl: `${MEDIA}/1.mp4` }, { status: "PREPARING", mediaUrl: `${MEDIA}/2.mp4` }]);
        expect(await prisma.request.findUniqueOrThrow({ where: { uuid: refused } })).toMatchObject({ status: "REJECTED", failure: { reason_code: "media_host_not_allowed", attempts: 1 } });
        expect((await prisma.processQueue.findMany({ where: { type: ProcessType.TRANSCRIPTION_PLAN }, orderBy: { id: "asc" } })).map((one) => [one.status, (one.details as Json).skippedReason ?? null])).toEqual([["PENDING", null], ["PENDING", null], ["SKIPPED", "request_failed"]]);
    });

    it("keeps the newest address of a request, by fired_at, whatever order its provide_media orders arrive in", async () => {
        const reordered = randomUUID();
        const staleRefused = randomUUID();
        const requests = app.get(RequestsService);
        const provide = (uuid: string, url: string, firedAt: string) => ({ uuid: randomUUID(), fired_at: firedAt, request: { uuid }, media: { url } });

        await requests.submitOrders([order(reordered), order(staleRefused)]);
        await drainQueue(app, [ProcessType.TRANSCRIPTION_PLAN]);

        expect(await requests.provideMedia([
            provide(reordered, `${MEDIA}/newer.mp4`, "2026-12-11T12:00:02.000Z"),
            provide(reordered, `${MEDIA}/older.mp4`, "2026-12-11T12:00:01.000Z"),
            provide(staleRefused, `${MEDIA}/newer.mp4`, "2026-12-11T12:00:02.000Z"),
            provide(staleRefused, "https://media.example.net/older.mp4", "2026-12-11T12:00:01.000Z"),
        ])).toBe(2);
        expect(await prisma.request.findMany({ where: { uuid: { in: [reordered, staleRefused] } }, select: { status: true, mediaUrl: true } })).toEqual([
            { status: "PREPARING", mediaUrl: `${MEDIA}/newer.mp4` },
            { status: "PREPARING", mediaUrl: `${MEDIA}/newer.mp4` },
        ]);
    });

    it("writes the other orders taken together when the database refuses one of them", async () => {
        const intake = new OrderIntake(prisma);
        const fine = randomUUID();
        const outcomes = await Promise.allSettled([
            intake.accept({ orderUuid: fine, name: "cancel_transcription", order: { request: { uuid: randomUUID() } } }),
            intake.accept({ orderUuid: randomUUID(), name: "transcribe_media", order: { request: { reference: "item\u0000-0042" } } }),
            intake.accept({ orderUuid: randomUUID(), name: "cancel_transcription", order: { request: { uuid: randomUUID() } } }),
        ]);

        expect(outcomes.map((outcome) => outcome.status)).toEqual(["fulfilled", "rejected", "fulfilled"]);
        expect(await prisma.processQueue.count({ where: { type: ProcessType.ORDER_INTAKE } })).toBe(2);
        expect(await prisma.processQueue.count({ where: { dedupeKey: `ORDER_INTAKE|${fine}` } })).toBe(1);
    });

    it("counts a list walked by cursor once, on its first page", async () => {
        engine.scenarios.set("/a.mp4", FakeEngine.medium([["es", 0, 5000]]));

        for (let index = 0; index < 3; index++) await ask("/a.mp4");

        const first = await call("GET", "/v1/transcriptions?limit=2&cursor=");

        await ask("/a.mp4");

        const second = await call("GET", `/v1/transcriptions?limit=2&cursor=${first.json.pagination.nextCursor}`);

        expect([first.json.pagination.total, second.json.pagination.total]).toEqual([3, 3]);
    });

    it("counts the queue without the finished jobs, and reads it once every few seconds", async () => {
        const operations = app.get(OperationsService);

        await prisma.processQueue.create({ data: { type: ProcessType.MEDIA_RELEASE, status: ProcessStatus.COMPLETED, details: { mediaId: "x" } } });

        expect((await operations.queue()).types).toEqual([]);

        await prisma.processQueue.create({ data: { type: ProcessType.MEDIA_RELEASE, status: ProcessStatus.PENDING, details: { mediaId: "y" } } });

        expect((await operations.queue()).types).toEqual([]);
    });
});
