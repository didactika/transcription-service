import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { ConfigService } from "@nestjs/config";
import { ProcessType } from "@prisma/client";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaService } from "../../src/database/prisma.service";
import TranscriptParts from "../../src/modules/assembly/transcript-parts";
import { EventOutbox } from "../../src/modules/events/event-outbox";
import { MessageSigner } from "../../src/modules/events/security/message-signer";
import { ProcessQueueService } from "../../src/modules/queue/process-queue.service";
import { RequestLedger } from "../../src/modules/requests/request-ledger";
import { OrderIntake } from "../../src/modules/orders/order-intake";
import { RequestsService } from "../../src/modules/requests/requests.service";
import { MediaRequests } from "../../src/modules/transcription/media-requests";
import { ServiceWorker } from "../../src/modules/worker/service.worker";
import { AssemblyRunner } from "../../src/modules/transcription/assembly.runner";
import { WindowRunner } from "../../src/modules/transcription/window.runner";
import { EngineClient } from "../../src/modules/engine/engine.client";
import { EngineScheduling } from "../../src/modules/engine/engine-scheduling";
import { FakeEngine } from "../support/fake-engine";
import { drainQueue } from "../support/queue-drain";
import { createTestApplication, outboxEvents, resetDatabase, writeKeys } from "../support/test-application";
import { randomUUID } from "node:crypto";
import type { TestKey } from "../support/types/test-application.types";
import type { Json } from "../support/types/transcriptions.types";

const MEDIA = "https://media.example.org";

describe("transcriptions", () => {
    const engine = new FakeEngine();
    let app: NestFastifyApplication;
    let keys: Record<string, TestKey>;

    const call = async (method: "GET" | "POST" | "DELETE", url: string, key: TestKey, payload?: unknown) => {
        const response = await app.inject({ method, url, headers: { ...key.header, ...(payload === undefined ? {} : { "content-type": "application/json" }) }, ...(payload === undefined ? {} : { payload: JSON.stringify(payload) }) });
        const json = response.headers["content-type"]?.toString().includes("json") && response.body ? JSON.parse(response.body) as Json : null;

        return { status: response.statusCode, json: json as Json, text: response.body, type: String(response.headers["content-type"] ?? "") };
    };

    const ask = async (path: string, extra: Json = {}, key: TestKey = keys.writer!) => await call("POST", "/v1/transcriptions", key, { media: { url: `${MEDIA}${path}` }, ...extra });

    beforeAll(async () => {
        await engine.start();
        keys = await writeKeys([
            { id: "writer", scopes: ["transcriptions:read", "transcriptions:write"] },
            { id: "other", scopes: ["transcriptions:read", "transcriptions:write"] },
            { id: "auditor", scopes: ["transcriptions:read", "transcriptions:read_all", "operations:read"] },
        ]);
        app = await createTestApplication();
    });

    afterAll(async () => {
        await app.close();
        await engine.stop();
    });

    beforeEach(async () => {
        await resetDatabase(app);
        engine.reset();
    });

    it("transcribes a medium window by window and publishes the result with its fingerprint", async () => {
        engine.scenarios.set("/lesson.mp4", FakeEngine.medium([["es", 1000, 20_000], ["es", 50_000, 70_000], ["es", 90_000, 110_000]]));

        const created = await ask("/lesson.mp4", { request: { reference: "batch-2026-12/item-0042" } });

        expect(created.status).toBe(201);
        expect(created.json).toMatchObject({ status: "queued", reference: "batch-2026-12/item-0042", media: { host: "media.example.org" }, source: "api" });
        expect(created.json).not.toHaveProperty("media.url");

        await drainQueue(app);

        const read = await call("GET", `/v1/transcriptions/${created.json.uuid}`, keys.writer!);

        expect(read.json).toMatchObject({ status: "completed", language: "es", windows: { total: 2, done: 2 }, duration_seconds: 112, failure: null });
        expect(read.json.history.map((step: Json) => step.status)).toEqual(["queued", "preparing", "prepared", "transcribing", "assembling", "completed"]);
        expect(read.json).toMatchObject({ stage: null, waiting_for: null, windows: { running: 0 }, media: { attempt: 1, requests: 0 } });
        expect(read.json.languages).toEqual([{ language: "es", speech_seconds: 59, share: 1, confidence: 0.9, transcribed: true }]);

        const events = await outboxEvents(app);

        expect(events.map((event) => event.name)).toEqual(["language_detected", "transcription_started", "transcription_completed"]);

        const completed = events[2]!.payload as Json;
        const result = await call("GET", `/v1/transcriptions/${created.json.uuid}/result`, keys.writer!);

        expect(completed.request).toEqual({ uuid: created.json.uuid, reference: "batch-2026-12/item-0042" });
        expect(completed.transcript).toMatchObject({ language: "es", part: { index: 0, count: 1 }, segment_count: result.json.transcript.segments.length });
        expect(completed.transcript.segments).toEqual(result.json.transcript.segments);
        expect(completed.transcript.sha256).toBe(TranscriptParts.fingerprint(result.json.transcript.segments).sha256);
        expect(completed.metrics).toMatchObject({ model: "primary" });
        expect(result.json.transcript.segments.every((segment: Json) => segment.language === undefined)).toBe(true);
        expect(result.json.transcript).not.toHaveProperty("words");
        expect(await app.get(PrismaService).mediaWindow.count()).toBe(0);
        expect(engine.mediaKept()).toBe(0);
        expect((await app.get(PrismaService).request.findUniqueOrThrow({ where: { uuid: created.json.uuid } })).mediaUrl).toBeNull();
    });

    it("gives the result as WebVTT, SubRip, text and JSON with the words when they were asked for", async () => {
        engine.scenarios.set("/words.mp4", FakeEngine.medium([["es", 1000, 4000]]));

        const created = await ask("/words.mp4", { options: { word_timestamps: true } });

        await drainQueue(app);

        const vtt = await call("GET", `/v1/transcriptions/${created.json.uuid}/result?format=vtt`, keys.writer!);
        const srt = await call("GET", `/v1/transcriptions/${created.json.uuid}/result?format=srt`, keys.writer!);
        const text = await call("GET", `/v1/transcriptions/${created.json.uuid}/result?format=text`, keys.writer!);
        const json = await call("GET", `/v1/transcriptions/${created.json.uuid}/result?words=true`, keys.writer!);

        expect(vtt.type).toContain("text/vtt");
        expect(vtt.text).toMatch(/^WEBVTT\n\n00:00:0\d\.\d{3} --> 00:00:0\d\.\d{3}\nes1w0 es1w1 es1w2\.\n$/);
        expect(srt.text).toMatch(/^1\n00:00:0\d,\d{3} --> 00:00:0\d,\d{3}\nes1w0 es1w1 es1w2\.\n/);
        expect(text.text.trim()).toBe("es1w0 es1w1 es1w2.");
        expect(json.json.transcript.words).toHaveLength(3);
        expect(json.json.transcript.words[0]).toEqual({ start_ms: 1000, end_ms: 2000, text: "es1w0", language: "es" });
    });

    it("keeps every segment in one language and lists the languages of a multilingual medium", async () => {
        engine.scenarios.set("/two.mp4", FakeEngine.medium([["es", 0, 30_000], ["en", 31_000, 41_000], ["es", 42_000, 60_000]]));

        const created = await ask("/two.mp4");

        await drainQueue(app);

        const result = await call("GET", `/v1/transcriptions/${created.json.uuid}/result`, keys.writer!);
        const segments = result.json.transcript.segments as Json[];

        expect(result.json.transcript.language).toBe("es");
        expect(result.json.transcript.languages.map((one: Json) => [one.language, one.transcribed])).toEqual([["es", true], ["en", true]]);
        expect(segments.filter((segment) => segment.language === "en").map((segment) => segment.text).join(" ")).toBe("en31w0 en31w1 en31w2.");
        expect(segments.filter((segment) => segment.language === undefined).every((segment) => String(segment.text).startsWith("es"))).toBe(true);

        const detected = (await outboxEvents(app)).find((event) => event.name === "language_detected")!.payload as Json;

        expect(detected).toMatchObject({ language: "es", languages: [{ language: "es" }, { language: "en" }] });
        expect(detected.languages[0]).not.toHaveProperty("transcribed");
    });

    it("leaves out a secondary language without a model, and fails a medium none of whose languages has one", async () => {
        engine.scenarios.set("/mixed.mp4", FakeEngine.medium([["es", 0, 30_000], ["eu", 31_000, 41_000]]));
        engine.scenarios.set("/basque.mp4", FakeEngine.medium([["eu", 0, 30_000]]));

        const mixed = await ask("/mixed.mp4");
        const basque = await ask("/basque.mp4", { request: { reference: "example-100002" } });

        await drainQueue(app);

        const result = await call("GET", `/v1/transcriptions/${mixed.json.uuid}/result`, keys.writer!);
        const failed = await call("GET", `/v1/transcriptions/${basque.json.uuid}`, keys.writer!);

        expect(result.json.transcript.languages.map((one: Json) => [one.language, one.transcribed])).toEqual([["es", true], ["eu", false]]);
        expect(result.json.transcript.segments.some((segment: Json) => segment.language === "eu")).toBe(false);
        expect(failed.json).toMatchObject({ status: "rejected", failure: { reason_code: "language_unsupported", retryable: false, side: "requester" } });
        expect((await outboxEvents(app)).filter((event) => event.name === "transcription_failed").map((event) => event.payload.request)).toEqual([{ uuid: basque.json.uuid, reference: "example-100002" }]);
        expect(engine.mediaKept()).toBe(0);
    });

    it("keeps the stretches the engine left out for review and gives them in the result and in the event", async () => {
        engine.scenarios.set("/looped.mp4", FakeEngine.medium([["es", 1000, 20_000], ["es", 50_000, 70_000], ["es", 90_000, 110_000]]));
        engine.review = [
            { start_ms: 95_000, end_ms: 97_400, reason: "repetition" },
            { start_ms: 4000, end_ms: 16_000, reason: "repetition" },
        ];

        const created = await ask("/looped.mp4");

        await drainQueue(app);

        const expected = [
            { start_ms: 4000, end_ms: 16_000, reason: "repetition" },
            { start_ms: 95_000, end_ms: 97_400, reason: "repetition" },
        ];
        const read = await call("GET", `/v1/transcriptions/${created.json.uuid}`, keys.writer!);
        const result = await call("GET", `/v1/transcriptions/${created.json.uuid}/result`, keys.writer!);
        const completed = (await outboxEvents(app)).find((event) => event.name === "transcription_completed")!.payload as Json;
        const stored = await app.get(PrismaService).transcript.findUniqueOrThrow({ where: { requestUuid: created.json.uuid } });

        expect(read.json.status).toBe("completed");
        expect(stored.review).toEqual(expected);
        expect(result.json.transcript.review).toEqual(expected);
        expect(completed.transcript.review).toEqual(expected);
    });

    it("gives an empty review when nothing was left out, also from an engine that does not report it", async () => {
        engine.scenarios.set("/clean.mp4", FakeEngine.medium([["es", 1000, 4000]]));
        engine.withoutReview = true;

        const created = await ask("/clean.mp4");

        await drainQueue(app);

        const result = await call("GET", `/v1/transcriptions/${created.json.uuid}/result`, keys.writer!);
        const completed = (await outboxEvents(app)).find((event) => event.name === "transcription_completed")!.payload as Json;

        expect(result.json.transcript.review).toEqual([]);
        expect(completed.transcript.review).toEqual([]);
    });

    it("completes a medium without speech with no segments", async () => {
        engine.scenarios.set("/silence.mp4", FakeEngine.medium([], 184_000));

        const created = await ask("/silence.mp4");

        await drainQueue(app);

        const events = await outboxEvents(app);
        const completed = events.find((event) => event.name === "transcription_completed")!.payload as Json;

        expect(events.map((event) => event.name)).toEqual(["transcription_completed"]);
        expect(completed.transcript).toMatchObject({ language: null, languages: [], segments: [], segment_count: 0, duration_seconds: 184, bytes: 2 });
        expect((await call("GET", `/v1/transcriptions/${created.json.uuid}`, keys.writer!)).json.status).toBe("completed");
    });

    it("fails at once when the address no longer gives access, and retries when the medium cannot be reached for now", async () => {
        engine.scenarios.set("/expired.mp4", { kind: "error", status: 422, code: "media_access_denied", message: "The address no longer gives access", retryable: true });
        engine.scenarios.set("/flaky.mp4", { kind: "error", status: 422, code: "media_unreachable", message: "The address does not answer", retryable: true });

        const expired = await ask("/expired.mp4");
        const flaky = await ask("/flaky.mp4");
        const outcomes = await drainQueue(app);

        expect((await call("GET", `/v1/transcriptions/${expired.json.uuid}`, keys.writer!)).json).toMatchObject({ status: "rejected", failure: { reason_code: "media_access_denied", retryable: true, side: "requester" } });
        expect((await call("GET", `/v1/transcriptions/${flaky.json.uuid}`, keys.writer!)).json).toMatchObject({ status: "preparing", stage: "retrying", waiting_for: null });
        expect(outcomes.find((one) => one.result === "retry")).toMatchObject({ type: ProcessType.TRANSCRIPTION_PLAN, newDetails: { failureCode: "media_unreachable" } });
    });

    it("waits without spending an attempt while the engine is full, and prepares the medium again when the engine lost it", async () => {
        engine.scenarios.set("/busy.mp4", FakeEngine.medium([["es", 0, 10_000]]));
        engine.busy = 1;

        const created = await ask("/busy.mp4");
        const first = await drainQueue(app);

        expect(first[0]).toMatchObject({ result: "notYet", retryAfterMs: 1000 });

        await drainQueue(app, [ProcessType.TRANSCRIPTION_PLAN]);
        engine.forgetMedia();
        await drainQueue(app);

        const prepares = engine.calls.filter((one) => one.method === "POST" && one.path === "/engine/v1/media");

        expect(prepares).toHaveLength(3);
        expect(prepares[2]!.body).toMatchObject({ languages: ["es"] });
        expect((await call("GET", `/v1/transcriptions/${created.json.uuid}`, keys.writer!)).json.status).toBe("completed");
        expect(engine.mediaKept()).toBe(0);
        expect(await app.get(PrismaService).engineCall.count({ where: { details: { path: ["result", "code"], equals: "engine_full" } } })).toBe(0);
        expect(await app.get(PrismaService).engineCall.count({ where: { details: { path: ["result", "code"], equals: "media_not_found" } } })).toBe(0);
    });

    it("records the orders of the bus in batches and applies them in one pass of the worker, cancellations first", async () => {
        const intake = new OrderIntake(app.get(PrismaService));
        const prisma = app.get(PrismaService);
        const uuids = Array.from({ length: 150 }, () => randomUUID());
        const canceled = uuids[7]!;
        const transcribe = (uuid: string) => intake.accept({ orderUuid: randomUUID(), name: "transcribe_media", order: { uuid: randomUUID(), fired_at: new Date().toISOString(), request: { uuid, priority: "normal" }, media: {}, options: { languages: [], word_timestamps: false, segmentation: {} } } });

        await Promise.all([...uuids.map(transcribe), intake.accept({ orderUuid: randomUUID(), name: "cancel_transcription", order: { uuid: randomUUID(), fired_at: new Date().toISOString(), request: { uuid: canceled } } })]);

        expect(await prisma.processQueue.count({ where: { type: ProcessType.ORDER_INTAKE, status: "PENDING" } })).toBe(151);

        const outcomes = await drainQueue(app, [ProcessType.ORDER_INTAKE]);

        expect(outcomes).toHaveLength(1);
        expect(outcomes[0]).toMatchObject({ result: "succeeded", reason: "151 orders applied" });
        expect(await prisma.request.count({ where: { uuid: { in: uuids }, status: "QUEUED" } })).toBe(149);
        expect(await prisma.request.findUniqueOrThrow({ where: { uuid: canceled } })).toMatchObject({ status: "CANCELED" });
        expect(await prisma.processQueue.count({ where: { type: ProcessType.TRANSCRIPTION_PLAN } })).toBe(149);
    });

    it("asks for the medium of an order only when its turn comes, and transcribes once it is given", async () => {
        engine.scenarios.set("/later.mp4", FakeEngine.medium([["es", 0, 10_000]]));

        const uuid = randomUUID();
        const requests = app.get(RequestsService);
        const prisma = app.get(PrismaService);

        await requests.submitOrders([{ uuid: randomUUID(), fired_at: new Date().toISOString(), request: { uuid, reference: "example-100009", priority: "normal" }, media: { content_type: "video/mp4" }, options: { languages: [], word_timestamps: false, segmentation: {} } }]);

        expect(await prisma.request.findUniqueOrThrow({ where: { uuid } })).toMatchObject({ status: "QUEUED", mediaUrl: null });

        await drainQueue(app);

        expect(await prisma.request.findUniqueOrThrow({ where: { uuid } })).toMatchObject({ status: "AWAITING_MEDIA", mediaRequests: 1, waitingFor: "requester" });
        expect((await outboxEvents(app)).filter((one) => one.name === "media_requested").map((one) => one.payload)).toMatchObject([{ request: { uuid, reference: "example-100009" }, attempt: 1 }]);
        expect(engine.calls.filter((one) => one.method === "POST")).toHaveLength(0);

        await requests.provideMedia([{ uuid: randomUUID(), fired_at: new Date().toISOString(), request: { uuid }, media: { url: `${MEDIA}/later.mp4` } }]);

        expect(await prisma.request.findUniqueOrThrow({ where: { uuid } })).toMatchObject({ status: "PREPARING", stage: "waiting_lane", waitingFor: "engine_lane" });
        await drainQueue(app);

        expect((await call("GET", `/v1/transcriptions/${uuid}`, keys.auditor!)).json.status).toBe("completed");
        expect((await prisma.request.findUniqueOrThrow({ where: { uuid } })).history).toMatchObject([{ status: "queued" }, { status: "awaiting_media", reason: "media_requested" }, { status: "preparing", reason: "media_provided" }, { status: "prepared" }, { status: "transcribing" }, { status: "assembling" }, { status: "completed" }]);
    });

    it("lets queued requests into the pipeline, from the API and from orders, one per claim, while the prepared reserve and the pipeline have room", async () => {
        const prisma = app.get(PrismaService);
        const requests = app.get(RequestsService);
        const deferred = async (): Promise<string> => {
            const uuid = randomUUID();

            await requests.submitOrders([{ uuid: randomUUID(), fired_at: new Date().toISOString(), request: { uuid, priority: "normal" }, media: {}, options: { languages: [], word_timestamps: false, segmentation: {} } }]);

            return uuid;
        };
        const worker = app.get(ServiceWorker) as unknown as { claimCondition(type: ProcessType): import("@prisma/client").Prisma.Sql };
        const claim = async (): Promise<string[]> => {
            const claimed = await app.get(ProcessQueueService).claim([ProcessType.TRANSCRIPTION_PLAN], 10, "test-worker", worker.claimCondition(ProcessType.TRANSCRIPTION_PLAN));

            return claimed.map((one) => (one.details as { requestUuid: string }).requestUuid).sort();
        };
        const putBack = async (): Promise<void> => {
            await prisma.processQueue.updateMany({ where: { status: "PROCESSING" }, data: { status: "PENDING", lockedBy: null, lockedAt: null } });
        };
        const set = async (uuid: string, status: "PREPARING" | "PREPARED" | "TRANSCRIBING"): Promise<void> => {
            await prisma.request.update({ where: { uuid }, data: { status, mediaUrl: `${MEDIA}/a.mp4` } });
        };

        await app.get(EngineClient).capacity();

        expect(app.get(EngineScheduling).limits()).toEqual({ slots: 2, windowsPerRequest: null, preparedReserve: 2, pipelineRequests: 4 });

        const transcribing = await deferred();
        const prepared = await deferred();

        await set(transcribing, "TRANSCRIBING");
        await set(prepared, "PREPARED");
        await prisma.processQueue.deleteMany({ where: { details: { path: ["requestUuid"], equals: transcribing } } });
        await prisma.processQueue.deleteMany({ where: { details: { path: ["requestUuid"], equals: prepared } } });

        const order = await deferred();
        const located = await ask("/located.mp4");
        const other = await ask("/other.mp4", { request: { priority: "low" } });

        expect(await claim()).toEqual([located.json.uuid]);
        expect(await claim()).toEqual([]);

        await putBack();
        await set(located.json.uuid, "PREPARING");

        expect(await claim()).toEqual([located.json.uuid]);

        await putBack();
        await set(prepared, "TRANSCRIBING");

        expect(await claim()).toEqual([located.json.uuid, other.json.uuid].sort());

        await putBack();
        await set(other.json.uuid, "PREPARING");
        await set(located.json.uuid, "TRANSCRIBING");

        expect(await claim()).toEqual([located.json.uuid, other.json.uuid].sort());
        expect(await prisma.request.findUniqueOrThrow({ where: { uuid: order } })).toMatchObject({ status: "QUEUED", waitingFor: "pipeline" });
    });

    it("asks again for a medium not given in time, and fails the request after the last question", async () => {
        const uuid = randomUUID();
        const prisma = app.get(PrismaService);
        const media = app.get(MediaRequests);

        await app.get(RequestsService).submitOrders([{ uuid: randomUUID(), fired_at: new Date().toISOString(), request: { uuid, priority: "normal" }, media: {}, options: { languages: [], word_timestamps: false, segmentation: {} } }]);
        await drainQueue(app);

        const later = (minutes: number): Date => new Date(Date.now() + minutes * 60_000);

        expect(await media.sweep(later(1))).toEqual({ asked: 0, failed: 0, requeued: 0 });
        expect(await media.sweep(later(11))).toEqual({ asked: 1, failed: 0, requeued: 0 });
        expect(await media.sweep(later(22))).toEqual({ asked: 1, failed: 0, requeued: 0 });
        expect(await media.sweep(later(33))).toEqual({ asked: 0, failed: 1, requeued: 0 });
        expect(await prisma.request.findUniqueOrThrow({ where: { uuid } })).toMatchObject({ status: "REJECTED", failure: { reason_code: "media_unreachable", side: "requester" } });
        expect((await outboxEvents(app)).filter((one) => one.name === "media_requested").map((one) => one.payload.attempt)).toEqual([1, 2, 3]);
    });

    const order = async (): Promise<string> => {
        const uuid = randomUUID();

        await app.get(RequestsService).submitOrders([{ uuid: randomUUID(), fired_at: new Date().toISOString(), request: { uuid, priority: "normal" }, media: {}, options: { languages: [], word_timestamps: false, segmentation: {} } }]);

        return uuid;
    };
    const provide = async (uuid: string, path: string): Promise<void> => {
        await app.get(RequestsService).provideMedia([{ uuid: randomUUID(), fired_at: new Date().toISOString(), request: { uuid }, media: { url: `${MEDIA}${path}` } }]);
    };
    const denied = { kind: "error", status: 422, code: "media_access_denied", message: "The address no longer gives access", retryable: true } as const;

    it("plans a request whose medium arrives while the job that asked for it is still running", async () => {
        engine.scenarios.set("/race.mp4", FakeEngine.medium([["es", 0, 10_000]]));

        const prisma = app.get(PrismaService);
        const uuid = await order();

        await drainQueue(app);

        const plan = await prisma.processQueue.findFirstOrThrow({ where: { type: ProcessType.TRANSCRIPTION_PLAN, details: { path: ["requestUuid"], equals: uuid } } });

        await prisma.processQueue.update({ where: { id: plan.id }, data: { status: "PROCESSING", lockedBy: "test-worker", lockedAt: new Date() } });
        await provide(uuid, "/race.mp4");
        await prisma.processQueue.update({ where: { id: plan.id }, data: { status: "PENDING", lockedBy: null, lockedAt: null } });
        await drainQueue(app);

        expect((await call("GET", `/v1/transcriptions/${uuid}`, keys.auditor!)).json.status).toBe("completed");
    });

    it("queues again the plan of a queued request that has no plan, with its medium or without it", async () => {
        engine.scenarios.set("/stranded.mp4", FakeEngine.medium([["es", 0, 10_000]]));

        const prisma = app.get(PrismaService);
        const uuid = await order();

        await prisma.processQueue.deleteMany({ where: { details: { path: ["requestUuid"], equals: uuid } } });
        await prisma.request.update({ where: { uuid }, data: { mediaUrl: `${MEDIA}/stranded.mp4`, mediaHost: "media.example.org" } });

        expect(await app.get(MediaRequests).sweep()).toEqual({ asked: 0, failed: 0, requeued: 1 });
        expect(await app.get(MediaRequests).sweep()).toEqual({ asked: 0, failed: 0, requeued: 0 });

        const withoutMedium = await order();

        await prisma.processQueue.deleteMany({ where: { details: { path: ["requestUuid"], equals: withoutMedium } } });

        expect(await app.get(MediaRequests).sweep()).toEqual({ asked: 0, failed: 0, requeued: 1 });

        await drainQueue(app);

        expect((await call("GET", `/v1/transcriptions/${uuid}`, keys.auditor!)).json.status).toBe("completed");
    });

    it("asks for a new address when the one given expired before planning, and fails once the questions run out", async () => {
        engine.scenarios.set("/expired-order.mp4", denied);
        engine.scenarios.set("/fresh.mp4", FakeEngine.medium([["es", 0, 10_000]]));

        const prisma = app.get(PrismaService);
        const renewed = await order();
        const exhausted = await order();

        await drainQueue(app);

        for (const uuid of [renewed, exhausted]) await provide(uuid, "/expired-order.mp4");
        await drainQueue(app);

        expect(await prisma.request.findUniqueOrThrow({ where: { uuid: renewed } })).toMatchObject({ status: "AWAITING_MEDIA", mediaUrl: null, mediaRequests: 2 });

        await provide(renewed, "/fresh.mp4");

        for (let question = 2; question <= 3; question++) {
            await provide(exhausted, "/expired-order.mp4");
            await drainQueue(app);
        }

        expect((await call("GET", `/v1/transcriptions/${renewed}`, keys.auditor!)).json.status).toBe("completed");
        expect(await prisma.request.findUniqueOrThrow({ where: { uuid: exhausted } })).toMatchObject({ status: "REJECTED", mediaRequests: 3, failure: { reason_code: "media_access_denied" } });

        const attempts = (await outboxEvents(app)).filter((one) => one.name === "media_requested" && (one.payload.request as { uuid: string }).uuid === exhausted).map((one) => one.payload.attempt);

        expect(attempts).toEqual([1, 2, 3]);
    });

    it("reads a lost medium again once for all the windows of its request", async () => {
        engine.scenarios.set("/shared.mp4", FakeEngine.medium([["es", 1000, 20_000], ["es", 70_000, 90_000], ["es", 140_000, 160_000]]));

        const created = await ask("/shared.mp4");
        const prisma = app.get(PrismaService);

        await drainQueue(app, [ProcessType.TRANSCRIPTION_PLAN]);
        engine.forgetMedia();

        const windows = await prisma.processQueue.findMany({ where: { type: ProcessType.TRANSCRIPTION_WINDOW, details: { path: ["requestUuid"], equals: created.json.uuid } } });
        const runner = app.get(WindowRunner);
        const reads = (): number => engine.calls.filter((one) => one.method === "POST" && one.path === "/engine/v1/media").length;
        const before = reads();

        expect(windows.length).toBeGreaterThan(1);

        const outcomes = await Promise.all(windows.map(async (one) => await runner.run(one)));

        expect(outcomes.every((one) => one.result === "succeeded")).toBe(true);
        expect(reads() - before).toBe(1);
    });

    it("asks for a new address when the engine lost the medium of a window and the address expired", async () => {
        engine.scenarios.set("/window.mp4", FakeEngine.medium([["es", 0, 10_000]]));
        engine.scenarios.set("/window-again.mp4", FakeEngine.medium([["es", 0, 10_000]]));

        const prisma = app.get(PrismaService);
        const uuid = await order();

        await drainQueue(app);
        await provide(uuid, "/window.mp4");
        await drainQueue(app, [ProcessType.TRANSCRIPTION_PLAN]);
        engine.forgetMedia();
        engine.scenarios.set("/window.mp4", denied);

        const waited = await drainQueue(app, [ProcessType.TRANSCRIPTION_WINDOW]);

        expect(waited[0]).toMatchObject({ result: "notYet", reason: "the address expired: media_requested" });
        expect(await prisma.request.findUniqueOrThrow({ where: { uuid } })).toMatchObject({ status: "TRANSCRIBING", mediaUrl: null, mediaRequests: 2, waitingFor: "requester", windowsRunning: 0 });

        await provide(uuid, "/window-again.mp4");
        await drainQueue(app);

        expect((await call("GET", `/v1/transcriptions/${uuid}`, keys.auditor!)).json.status).toBe("completed");
    });

    it("waits without spending attempts nor writing failed calls while the engine restarts", async () => {
        engine.scenarios.set("/restart.mp4", FakeEngine.medium([["es", 0, 10_000]]));
        engine.down = 3;

        const created = await ask("/restart.mp4");
        const first = await drainQueue(app);

        expect(first[0]).toMatchObject({ result: "notYet", reason: "engine_unavailable" });

        for (let pass = 0; pass < 5 && (await app.get(PrismaService).processQueue.count({ where: { status: "PENDING" } })) > 0; pass++) await drainQueue(app);

        expect((await call("GET", `/v1/transcriptions/${created.json.uuid}`, keys.writer!)).json.status).toBe("completed");
        expect(await app.get(PrismaService).engineCall.count({ where: { status: "failed" } })).toBe(0);
        expect(await app.get(PrismaService).processQueue.count({ where: { attempts: { gt: 1 }, details: { path: ["requestUuid"], equals: created.json.uuid } } })).toBe(0);
    });

    it("keeps one row per call to the engine: a retry updates it, from retrying to completed", async () => {
        engine.scenarios.set("/flaky.mp4", FakeEngine.medium([["es", 0, 10_000]]));

        const created = await ask("/flaky.mp4");

        await drainQueue(app, [ProcessType.TRANSCRIPTION_PLAN]);
        engine.broken = 1;
        await drainQueue(app, [ProcessType.TRANSCRIPTION_WINDOW]);

        const key = `transcribe:${created.json.uuid}:0`;

        expect(await app.get(PrismaService).engineCall.findUniqueOrThrow({ where: { callKey: key } })).toMatchObject({ status: "retrying", attempts: 1, details: { result: { code: "engine_error" } } });

        await drainQueue(app);

        expect((await call("GET", `/v1/transcriptions/${created.json.uuid}`, keys.writer!)).json.status).toBe("completed");
        expect(await app.get(PrismaService).engineCall.findMany({ where: { callKey: { contains: created.json.uuid } }, orderBy: { callKey: "asc" } })).toMatchObject([
            { callKey: `prepare:${created.json.uuid}`, status: "completed", attempts: 1 },
            { callKey: key, status: "completed", attempts: 2 },
        ]);
    });

    it("cancels a request, erases what is left of it and skips the windows that had not started", async () => {
        engine.scenarios.set("/long.mp4", FakeEngine.medium([["es", 0, 50_000], ["es", 70_000, 120_000], ["es", 140_000, 190_000]]));

        const created = await ask("/long.mp4", { request: { reference: "example-100003" } });

        await drainQueue(app, [ProcessType.TRANSCRIPTION_PLAN]);

        const canceled = await call("DELETE", `/v1/transcriptions/${created.json.uuid}`, keys.writer!);
        const outcomes = await drainQueue(app);

        expect(canceled.status).toBe(202);
        expect(canceled.json.status).toBe("canceled");
        expect(outcomes.filter((one) => one.type === ProcessType.TRANSCRIPTION_WINDOW)).toEqual([]);
        const windows = await app.get(PrismaService).processQueue.findMany({ where: { type: ProcessType.TRANSCRIPTION_WINDOW } });

        expect(windows.length).toBeGreaterThan(0);
        expect(windows.every((one) => one.status === "SKIPPED" && (one.details as Json).skippedReason === "request_canceled" && one.dedupeKey === null)).toBe(true);
        expect((await outboxEvents(app)).map((event) => event.name)).toEqual(["language_detected", "transcription_canceled"]);
        expect(await app.get(PrismaService).mediaWindow.count()).toBe(0);
        expect(engine.mediaKept()).toBe(0);
        expect((await call("DELETE", `/v1/transcriptions/${created.json.uuid}`, keys.writer!)).json.status).toBe("canceled");
        expect((await outboxEvents(app)).filter((event) => event.name === "transcription_canceled")).toHaveLength(1);
    });

    it("leaves a completed request as it is when it is canceled, with its result and without transcription_canceled", async () => {
        engine.scenarios.set("/done.mp4", FakeEngine.medium([["es", 0, 5000]]));

        const created = await ask("/done.mp4");

        await drainQueue(app);

        const canceled = await call("DELETE", `/v1/transcriptions/${created.json.uuid}`, keys.writer!);

        expect(canceled.json.status).toBe("completed");
        expect(await app.get(PrismaService).transcript.count()).toBe(1);
        expect((await call("GET", `/v1/transcriptions/${created.json.uuid}/result`, keys.writer!)).status).toBe(200);
        expect((await outboxEvents(app)).map((event) => event.name)).not.toContain("transcription_canceled");
    });

    it("creates no new work for a repeated request.uuid, and refuses one used by another requester", async () => {
        engine.scenarios.set("/same.mp4", FakeEngine.medium([["es", 0, 5000]]));

        const uuid = "5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11";
        const first = await ask("/same.mp4", { request: { uuid } });
        const again = await ask("/same.mp4", { request: { uuid } });
        const stranger = await ask("/same.mp4", { request: { uuid } }, keys.other);

        expect([first.status, again.status, stranger.status]).toEqual([201, 200, 409]);
        expect(stranger.json.code).toBe("request_uuid_taken");
        expect(await app.get(PrismaService).processQueue.count({ where: { type: ProcessType.TRANSCRIPTION_PLAN } })).toBe(1);
    });

    it("refuses addresses it may not read, and bodies that do not follow the schema", async () => {
        const other = await call("POST", "/v1/transcriptions", keys.writer!, { media: { url: "https://media.example.net/a.mp4" } });
        const plain = await call("POST", "/v1/transcriptions", keys.writer!, { media: { url: "http://media.example.org/a.mp4" } });
        const extra = await call("POST", "/v1/transcriptions", keys.writer!, { media: { url: `${MEDIA}/a.mp4` }, colour: "blue" });
        const language = await call("POST", "/v1/transcriptions", keys.writer!, { media: { url: `${MEDIA}/a.mp4` }, options: { languages: ["not a language"] } });

        expect([other.status, other.json.code]).toEqual([422, "media_host_not_allowed"]);
        expect([plain.status, plain.json.code]).toEqual([422, "media_host_not_allowed"]);
        expect(extra.status).toBe(400);
        expect(language.status).toBe(400);
        expect(await app.get(PrismaService).request.count()).toBe(0);
    });

    it("lists by status and by reference, page by page, and shows each requester only its own", async () => {
        engine.scenarios.set("/a.mp4", FakeEngine.medium([["es", 0, 5000]]));

        for (let index = 0; index < 3; index++) await ask("/a.mp4", { request: { reference: `example-10000${index % 2}` } });

        await ask("/a.mp4", {}, keys.other);
        await drainQueue(app, [ProcessType.TRANSCRIPTION_PLAN]);

        const firstPage = await call("GET", "/v1/transcriptions?limit=2", keys.writer!);
        const secondPage = await call("GET", "/v1/transcriptions?limit=2&page=2", keys.writer!);
        const firstByCursor = await call("GET", "/v1/transcriptions?limit=2&cursor=", keys.writer!);
        const secondByCursor = await call("GET", `/v1/transcriptions?limit=2&cursor=${firstByCursor.json.pagination.nextCursor}`, keys.writer!);
        const both = await call("GET", "/v1/transcriptions?page=1&cursor=", keys.writer!);
        const byReference = await call("GET", "/v1/transcriptions?reference=example-100001", keys.writer!);
        const prepared = await call("GET", "/v1/transcriptions?status=prepared", keys.auditor!);
        const strangers = await call("GET", `/v1/transcriptions/${firstPage.json.data[0].uuid}`, keys.other!);

        expect(firstPage.json).toMatchObject({ data: [expect.anything(), expect.anything()], pagination: { page: 1, limit: 2, total: 3, totalPages: 2, hasNext: true, hasPrev: false } });
        expect(firstPage.json._links.next.href).toMatch(/\/v1\/transcriptions\?page=2&limit=2$/);
        expect(secondPage.json).toMatchObject({ data: [expect.anything()], pagination: { page: 2, hasNext: false, hasPrev: true } });
        expect(firstByCursor.json.data.map((one: { uuid: string }) => one.uuid)).toEqual(firstPage.json.data.map((one: { uuid: string }) => one.uuid));
        expect(secondByCursor.json).toMatchObject({ data: [{ uuid: secondPage.json.data[0].uuid }], pagination: { hasNext: false } });
        expect(secondByCursor.json._links).not.toHaveProperty("next");
        expect(both.status).toBe(400);
        expect(byReference.json.data).toHaveLength(1);
        expect(prepared.json.data).toHaveLength(4);
        expect(prepared.json.data[0]).toMatchObject({ status: "prepared", waiting_for: "window_slot", windows: { total: 1, done: 0, running: 0 } });
        expect(strangers.status).toBe(404);
    });

    it("answers 409 for a result not ready yet and 410 for one past its retention", async () => {
        engine.scenarios.set("/r.mp4", FakeEngine.medium([["es", 0, 5000]]));

        const created = await ask("/r.mp4");

        expect((await call("GET", `/v1/transcriptions/${created.json.uuid}/result`, keys.writer!)).status).toBe(409);

        await drainQueue(app);
        await app.get(PrismaService).transcript.deleteMany();

        expect((await call("GET", `/v1/transcriptions/${created.json.uuid}/result`, keys.writer!)).status).toBe(410);
    });

    it("cuts a result too large for one event into ordered parts that join back into the whole", async () => {
        engine.scenarios.set("/many.mp4", FakeEngine.medium(Array.from({ length: 40 }, (_, index) => ["es", index * 4000, index * 4000 + 3000] as const)));

        const created = await ask("/many.mp4");

        await drainQueue(app, [ProcessType.TRANSCRIPTION_PLAN, ProcessType.TRANSCRIPTION_WINDOW]);

        const config = app.get(ConfigService);
        const small = new ConfigService({ ...Object.fromEntries(["SEGMENT_MAX_CHARS", "SEGMENT_MAX_SECONDS", "RESULT_RETENTION_HOURS"].map((name) => [name, config.getOrThrow(name)])), EVENT_MAX_BYTES: 1500, EVENTS_ENABLED: true, EVENT_NAMESPACE: "transcription" });
        const assembly = new AssemblyRunner(small, app.get(PrismaService), app.get(RequestLedger), new EventOutbox(small, app.get(MessageSigner)), app.get(ProcessQueueService));
        const job = await app.get(PrismaService).processQueue.findFirstOrThrow({ where: { type: ProcessType.TRANSCRIPTION_ASSEMBLY } });

        expect((await assembly.run(job)).result).toBe("succeeded");

        const parts = (await outboxEvents(app)).filter((event) => event.name === "transcription_completed").map((event) => event.payload as Json);
        const joined = parts.flatMap((part) => part.transcript.segments);
        const result = await call("GET", `/v1/transcriptions/${created.json.uuid}/result`, keys.writer!);

        expect(parts.length).toBeGreaterThan(2);
        expect(parts.map((part) => part.transcript.part)).toEqual(parts.map((_, index) => ({ index, count: parts.length })));
        expect(parts.every((part) => Buffer.byteLength(JSON.stringify(part)) <= 1500)).toBe(true);
        expect(joined).toEqual(result.json.transcript.segments);
        expect(new Set(parts.map((part) => part.transcript.sha256))).toEqual(new Set([TranscriptParts.fingerprint(joined).sha256]));
    });

    it("tells the languages it transcribes and the capacity of the engine", async () => {
        const languages = await call("GET", "/v1/languages", keys.writer!);
        const capacity = await call("GET", "/v1/operations/engine", keys.auditor!);
        const forbidden = await call("GET", "/v1/operations/engine", keys.writer!);

        expect(languages.json.items).toEqual(["en", "es", "fr", "it", "pt"].map((language) => ({ language, model: "primary" })));
        expect(capacity.json).toMatchObject({ slots: 2, models: [{ name: "primary" }] });
        expect(forbidden.status).toBe(403);
    });

    it("writes every call to the engine with its duration", async () => {
        engine.scenarios.set("/log.mp4", FakeEngine.medium([["es", 0, 5000]]));
        await ask("/log.mp4");
        await drainQueue(app);

        const prisma = app.get(PrismaService);
        const deadline = Date.now() + 5000;

        while (await prisma.engineCall.count() < 3 && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 50));

        const calls = await prisma.engineCall.findMany({ orderBy: { id: "asc" } });

        expect(calls.map((one) => one.operation)).toEqual(["prepare", "transcribe", "release"]);
        expect(calls[1]!.details).toMatchObject({ request: { path: "/engine/v1/media/:media/windows" }, durationMs: expect.any(Number) });
    });
});
