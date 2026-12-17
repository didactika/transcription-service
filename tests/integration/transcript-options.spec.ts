import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaService } from "../../src/database/prisma.service";
import { RequestsService } from "../../src/modules/requests/requests.service";
import { FakeEngine } from "../support/fake-engine";
import { drainQueue } from "../support/queue-drain";
import { createTestApplication, outboxEvents, resetDatabase, writeKeys } from "../support/test-application";
import type { TestKey } from "../support/types/test-application.types";
import type { Json } from "../support/types/transcriptions.types";

const MEDIA = "https://media.example.org";

describe("the style of a transcript and the length of its regions", () => {
    const engine = new FakeEngine();
    let app: NestFastifyApplication;
    let keys: Record<string, TestKey>;

    const call = async (method: "GET" | "POST", url: string, payload?: unknown) => {
        const response = await app.inject({ method, url, headers: { ...keys.writer!.header, ...(payload === undefined ? {} : { "content-type": "application/json" }) }, ...(payload === undefined ? {} : { payload: JSON.stringify(payload) }) });

        return { status: response.statusCode, json: (response.body ? JSON.parse(response.body) : null) as Json };
    };

    const ask = async (path: string, options?: Json) => await call("POST", "/v1/transcriptions", { media: { url: `${MEDIA}${path}` }, ...(options ? { options } : {}) });
    const posts = (path: RegExp) => engine.calls.filter((one) => one.method === "POST" && path.test(one.path));
    const order = (uuid: string, options: Json) => ({ uuid: randomUUID(), fired_at: new Date().toISOString(), request: { uuid, priority: "normal" as const }, media: { url: `${MEDIA}/order.mp4` }, options: { languages: [], word_timestamps: false, segmentation: {}, ...options } });

    beforeAll(async () => {
        await engine.start();
        keys = await writeKeys([{ id: "writer", scopes: ["transcriptions:read", "transcriptions:write"] }]);
        app = await createTestApplication();
    });

    afterAll(async () => {
        await app.close();
        await engine.stop();
    });

    beforeEach(async () => {
        await resetDatabase(app);
        engine.reset();
        engine.scenarios.set("/talk.mp4", FakeEngine.medium([["es", 1000, 4000], ["es", 5000, 8000]]));
        engine.scenarios.set("/order.mp4", FakeEngine.medium([["es", 1000, 4000]]));
    });

    it("sends a request without the options as before, and shows it verbatim", async () => {
        const created = await ask("/talk.mp4");

        expect(created.status).toBe(201);
        expect(created.json.options).toEqual({ languages: [], word_timestamps: false, segmentation: {}, transcript_mode: "verbatim" });

        await drainQueue(app);

        expect(posts(/^\/engine\/v1\/options$/)).toHaveLength(0);
        expect(posts(/^\/engine\/v1\/media$/).map((one) => one.body)).toEqual([{ url: `${MEDIA}/talk.mp4`, languages: [] }]);
        expect(posts(/\/windows$/).every((one) => !("transcript_mode" in one.body!))).toBe(true);
        expect((await call("GET", `/v1/transcriptions/${created.json.uuid}`)).json.status).toBe("completed");
    });

    it("checks a clean transcript and a longest region with the engine, keeps them and carries them to every call that needs them", async () => {
        const created = await ask("/talk.mp4", { languages: ["es"], word_timestamps: true, transcript_mode: "clean", region_max_seconds: 12 });

        expect(created.status).toBe(201);
        expect(created.json.options).toMatchObject({ transcript_mode: "clean", region_max_seconds: 12 });
        expect(posts(/^\/engine\/v1\/options$/).map((one) => one.body)).toEqual([{ languages: ["es"], transcript_mode: "clean", region_max_seconds: 12 }]);

        await drainQueue(app);

        expect(posts(/^\/engine\/v1\/media$/).map((one) => one.body)).toEqual([{ url: `${MEDIA}/talk.mp4`, languages: ["es"], transcript_mode: "clean", region_max_seconds: 12 }]);
        expect(posts(/\/windows$/).map((one) => one.body!.transcript_mode)).toEqual(["clean"]);

        const read = await call("GET", `/v1/transcriptions/${created.json.uuid}`);
        const result = await call("GET", `/v1/transcriptions/${created.json.uuid}/result?words=true`);

        expect(read.json).toMatchObject({ status: "completed", options: { transcript_mode: "clean", region_max_seconds: 12 } });
        expect(result.json.transcript.words.map((word: Json) => word.text)).toEqual(["es1w0", "es1w2.", "es5w0", "es5w2."]);
    });

    it("carries the options to the medium read again after the engine lost it", async () => {
        const created = await ask("/talk.mp4", { transcript_mode: "clean", region_max_seconds: 12 });
        const prisma = app.get(PrismaService);

        engine.hold = async (one) => {
            if (one.path.endsWith("/windows") && posts(/\/windows$/).length === 1) engine.forgetMedia();
        };
        await drainQueue(app);

        const prepares = posts(/^\/engine\/v1\/media$/);

        expect(prepares.length).toBeGreaterThanOrEqual(2);
        expect(prepares.every((one) => one.body!.transcript_mode === "clean" && one.body!.region_max_seconds === 12)).toBe(true);
        expect(posts(/\/windows$/).every((one) => one.body!.transcript_mode === "clean")).toBe(true);
        expect((await prisma.request.findUniqueOrThrow({ where: { uuid: created.json.uuid } })).status).toBe("COMPLETED");
    });

    it("refuses a region longer than the model takes with what may be sent instead, and stores nothing", async () => {
        const refused = await ask("/talk.mp4", { region_max_seconds: 40 });

        expect(refused.status).toBe(422);
        expect(refused.json).toMatchObject({ status: 422, code: "option_unsupported", detail: "region_max_seconds must be between 1 and 35 for the model." });
        expect(refused.json.allowed).toEqual({ transcript_mode: ["verbatim", "clean"], region_max_seconds: { min: 1, max: 35 } });
        expect(await app.get(PrismaService).request.count()).toBe(0);
    });

    it("refuses a clean transcript of a model configured without it, and says it writes verbatim only", async () => {
        engine.modes = ["verbatim"];
        engine.clipSeconds = 30;

        const refused = await ask("/talk.mp4", { transcript_mode: "clean" });

        expect(refused.status).toBe(422);
        expect(refused.json).toMatchObject({ code: "option_unsupported", allowed: { transcript_mode: ["verbatim"], region_max_seconds: { min: 1, max: 30 } } });
        expect(refused.json.detail).toContain("verbatim");
        expect((await ask("/talk.mp4", { transcript_mode: "verbatim", region_max_seconds: 30 })).status).toBe(201);
        expect(posts(/^\/engine\/v1\/options$/)).toHaveLength(2);
    });

    it("refuses an invalid style or length as an invalid request, without asking the engine", async () => {
        expect((await ask("/talk.mp4", { transcript_mode: "tidy" })).json).toMatchObject({ status: 400, code: "invalid_request" });
        expect((await ask("/talk.mp4", { region_max_seconds: 0 })).json).toMatchObject({ status: 400, code: "invalid_request" });
        expect(posts(/^\/engine\/v1\/options$/)).toHaveLength(0);
    });

    it("takes the request when the engine cannot check it, and the engine refuses it before reading the medium", async () => {
        engine.modes = ["verbatim"];
        engine.down = 1;

        const created = await ask("/talk.mp4", { transcript_mode: "clean" });

        expect(created.status).toBe(201);

        await drainQueue(app);

        const read = await call("GET", `/v1/transcriptions/${created.json.uuid}`);

        expect(read.json).toMatchObject({ status: "rejected", failure: { reason_code: "option_unsupported", side: "requester", retryable: false } });
        expect(read.json.failure).not.toHaveProperty("allowed");
        expect(posts(/\/windows$/)).toHaveLength(0);
    });

    it("cuts the regions of an order at the length it asks for, and fails one the model cannot take with option_unsupported", async () => {
        const requests = app.get(RequestsService);
        const longer = randomUUID();
        const tooLong = randomUUID();

        await requests.submitOrders([order(longer, { region_max_seconds: 30 }), order(tooLong, { region_max_seconds: 40 })]);
        await drainQueue(app);

        const prisma = app.get(PrismaService);

        expect(await prisma.request.findUniqueOrThrow({ where: { uuid: longer } })).toMatchObject({ status: "COMPLETED", options: { region_max_seconds: 30 } });
        expect(posts(/^\/engine\/v1\/media$/).some((one) => one.body!.region_max_seconds === 30)).toBe(true);

        const failed = (await outboxEvents(app)).filter((one) => one.name === "transcription_failed").map((one) => one.payload as Json);

        expect(failed).toHaveLength(1);
        expect(failed[0]).toMatchObject({ request: { uuid: tooLong }, failure: { reason_code: "option_unsupported", side: "requester" } });
        expect(failed[0]!.failure).not.toHaveProperty("allowed");
        expect(await prisma.request.findUniqueOrThrow({ where: { uuid: tooLong } })).toMatchObject({ status: "REJECTED" });
    });

    it("transcribes an order in the style it asks for, and fails one the model cannot write with option_unsupported", async () => {
        const requests = app.get(RequestsService);
        const clean = randomUUID();
        const plain = randomUUID();

        await requests.submitOrders([order(clean, { transcript_mode: "clean" }), order(plain, {})]);
        await drainQueue(app);

        const prisma = app.get(PrismaService);

        expect(await prisma.request.findUniqueOrThrow({ where: { uuid: clean } })).toMatchObject({ status: "COMPLETED", options: { transcript_mode: "clean" } });
        expect((await prisma.request.findUniqueOrThrow({ where: { uuid: plain } })).options).toEqual({ languages: [], word_timestamps: false, segmentation: {} });

        const windows = posts(/\/windows$/);

        expect(windows.map((one) => one.body!.transcript_mode ?? null).sort()).toEqual(["clean", null]);

        await resetDatabase(app);
        engine.reset();
        engine.scenarios.set("/order.mp4", FakeEngine.medium([["es", 1000, 4000]]));
        engine.modes = ["verbatim"];

        const refused = randomUUID();

        await requests.submitOrders([order(refused, { transcript_mode: "clean" })]);
        await drainQueue(app);

        const failed = (await outboxEvents(app)).filter((one) => one.name === "transcription_failed").map((one) => one.payload as Json);

        expect(failed).toHaveLength(1);
        expect(failed[0]).toMatchObject({ request: { uuid: refused }, failure: { reason_code: "option_unsupported", side: "requester", retryable: false } });
        expect(failed[0]!.failure).not.toHaveProperty("allowed");
        expect(await prisma.request.findUniqueOrThrow({ where: { uuid: refused } })).toMatchObject({ status: "REJECTED" });
        expect(posts(/\/windows$/)).toHaveLength(0);
    });
});
