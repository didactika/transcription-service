import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaService } from "../../src/database/prisma.service";
import CursorUtils from "../../src/shared/utils/cursor.utils";
import { OpenApiContract } from "../support/contract";
import { FakeEngine } from "../support/fake-engine";
import { drainQueue } from "../support/queue-drain";
import { createTestApplication, outboxEvents, resetDatabase, writeKeys } from "../support/test-application";
import type { TestKey } from "../support/types/test-application.types";
import type { Json } from "../support/types/transcriptions.types";

const MEDIA = "https://media.example.org";

describe("the edges of the API", () => {
    const contract = new OpenApiContract();
    const engine = new FakeEngine();
    let app: NestFastifyApplication;
    let keys: Record<string, TestKey>;

    const send = async (method: "GET" | "POST" | "DELETE", url: string, key: TestKey, payload?: string, headers: Record<string, string> = {}) => {
        const response = await app.inject({ method, url, headers: { ...key.header, ...(payload === undefined ? {} : { "content-type": "application/json" }), ...headers }, ...(payload === undefined ? {} : { payload }) });
        const type = String(response.headers["content-type"] ?? "");

        return { status: response.statusCode, type, headers: response.headers, json: (type.includes("json") && response.body ? JSON.parse(response.body) : null) as Json };
    };
    const ask = async (body: Json, key: TestKey = keys.writer!) => await send("POST", "/v1/transcriptions", key, JSON.stringify(body));
    const agree = (method: string, route: string, answer: { status: number; type: string; json: Json }) => contract.check({ method, route, status: answer.status, contentType: answer.type, body: answer.json });

    beforeAll(async () => {
        await engine.start();
        keys = await writeKeys([
            { id: "writer", scopes: ["transcriptions:read", "transcriptions:write"] },
            { id: "other", scopes: ["transcriptions:read", "transcriptions:write"] },
            { id: "overseer", scopes: ["transcriptions:read", "transcriptions:write", "transcriptions:read_all"] },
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

    it.each([
        ["a NUL character in request.reference", { request: { reference: "batch\u0000-0042" }, media: { url: `${MEDIA}/a.mp4` } }, "request.reference"],
        ["half a surrogate pair in request.reference", { request: { reference: "batch-\ud800-0042" }, media: { url: `${MEDIA}/a.mp4` } }, "request.reference"],
        ["a NUL character in media.content_type", { media: { url: `${MEDIA}/a.mp4`, content_type: "video/mp4\u0000" } }, "media.content_type"],
        ["a NUL character in media.url", { media: { url: `${MEDIA}/a\u0000.mp4` } }, "media.url"],
    ])("refuses %s with 400 and stores nothing", async (_case, body, field) => {
        const answer = await ask(body);

        expect([answer.status, answer.json.code]).toEqual([400, "invalid_request"]);
        expect(answer.json.detail).toContain(field);
        expect(agree("POST", "/v1/transcriptions", answer)).toEqual([]);
        expect(await app.get(PrismaService).request.count()).toBe(0);
    });

    it.each([
        ["a NUL character in reference", "?reference=batch%00-0042"],
        ["a page in hexadecimal", "?page=0x10"],
        ["a limit in scientific notation", "?limit=1e1"],
        ["a page with spaces", "?page=%201"],
        ["a cursor with a date that is not one", `?cursor=${CursorUtils.encode({ created_at: "nope", uuid: "0d0f4a8e-3c55-4a43-9d57-6f6a1b2c3d4e", total: "3" })}`],
        ["a cursor with an identifier that is not a uuid", `?cursor=${CursorUtils.encode({ created_at: "2026-12-11T09:00:00.000Z", uuid: "x", total: "3" })}`],
        ["a cursor with a negative total", `?cursor=${CursorUtils.encode({ created_at: "2099-01-01T00:00:00.000Z", uuid: "0d0f4a8e-3c55-4a43-9d57-6f6a1b2c3d4e", total: "-5" })}`],
    ])("refuses a list query with %s with 400", async (_case, query) => {
        const answer = await send("GET", `/v1/transcriptions${query}`, keys.writer!);

        expect([answer.status, answer.json.code]).toEqual([400, "invalid_request"]);
        expect(agree("GET", "/v1/transcriptions", answer)).toEqual([]);
    });

    it("answers a body too large with 413 and one that is not JSON with 415, as problems the contract lists", async () => {
        const large = await send("POST", "/v1/transcriptions", keys.writer!, JSON.stringify({ media: { url: `${MEDIA}/a.mp4` }, request: { reference: "x".repeat(17 * 1024 * 1024) } }));
        const form = await send("POST", "/v1/transcriptions", keys.writer!, "<media/>", { "content-type": "application/xml" });

        expect([large.status, large.json.code, large.json.title]).toEqual([413, "payload_too_large", "Payload too large"]);
        expect([form.status, form.json.code, form.json.title]).toEqual([415, "unsupported_media_type", "Unsupported media type"]);
        expect([...agree("POST", "/v1/transcriptions", large), ...agree("POST", "/v1/transcriptions", form)]).toEqual([]);
    });

    it("sends the security headers with every answer, errors included", async () => {
        for (const answer of [await send("GET", "/v1/transcriptions", keys.writer!), await send("GET", "/v1/transcriptions/nope", keys.writer!)]) {
            expect(answer.headers).toMatchObject({ "cache-control": "no-store", "x-content-type-options": "nosniff", "referrer-policy": "no-referrer" });
        }
    });

    it("creates one request when the same request.uuid is asked for at once, and answers the others as repeated or taken", async () => {
        const uuid = randomUUID();
        const body = { request: { uuid }, media: { url: `${MEDIA}/a.mp4` } };
        const answers = await Promise.all([...Array.from({ length: 6 }, () => ask(body)), ...Array.from({ length: 3 }, () => ask(body, keys.other!))]);
        const writerWon = answers.findIndex((answer) => answer.status === 201) < 6;
        const ofWinner = writerWon ? answers.slice(0, 6) : answers.slice(6);
        const ofLoser = writerWon ? answers.slice(6) : answers.slice(0, 6);

        expect(answers.filter((answer) => answer.status === 201)).toHaveLength(1);
        expect(ofWinner.filter((answer) => answer.status !== 201).map((answer) => answer.status)).toEqual(Array.from({ length: ofWinner.length - 1 }, () => 200));
        expect(ofLoser.map((answer) => [answer.status, answer.json.code])).toEqual(Array.from({ length: ofLoser.length }, () => [409, "request_uuid_taken"]));
        expect(await app.get(PrismaService).request.count()).toBe(1);
        expect(await app.get(PrismaService).processQueue.count({ where: { type: "TRANSCRIPTION_PLAN" } })).toBe(1);
    });

    it("cancels once when a transcription is canceled several times at once", async () => {
        const created = await ask({ media: { url: `${MEDIA}/a.mp4` } });
        const answers = await Promise.all(Array.from({ length: 5 }, () => send("DELETE", `/v1/transcriptions/${created.json.uuid}`, keys.writer!)));

        expect(answers.map((answer) => [answer.status, answer.json.status])).toEqual(Array.from({ length: 5 }, () => [202, "canceled"]));
        expect((await outboxEvents(app)).filter((event) => event.name === "transcription_canceled")).toHaveLength(1);
    });

    it("lets transcriptions:read_all read the transcriptions of others, never cancel them nor take their request.uuid", async () => {
        const created = await ask({ media: { url: `${MEDIA}/a.mp4` } });
        const uuid = created.json.uuid as string;
        const read = await send("GET", `/v1/transcriptions/${uuid}`, keys.overseer!);
        const taken = await ask({ request: { uuid }, media: { url: `${MEDIA}/b.mp4` } }, keys.overseer!);
        const canceled = await send("DELETE", `/v1/transcriptions/${uuid}`, keys.overseer!);

        expect(read.status).toBe(200);
        expect([taken.status, taken.json.code]).toEqual([409, "request_uuid_taken"]);
        expect([canceled.status, canceled.json.code]).toEqual([404, "not_found"]);
        expect(agree("DELETE", "/v1/transcriptions/{uuid}", canceled)).toEqual([]);
        expect((await send("GET", `/v1/transcriptions/${uuid}`, keys.writer!)).json.status).toBe("queued");
        expect((await outboxEvents(app)).filter((event) => event.name === "transcription_canceled")).toEqual([]);
    });

    it("gives no result for a canceled transcription, and keeps it canceled when asked to cancel again", async () => {
        engine.scenarios.set("/a.mp4", FakeEngine.medium([["es", 1000, 20_000]]));

        const created = await ask({ media: { url: `${MEDIA}/a.mp4` } });

        await send("DELETE", `/v1/transcriptions/${created.json.uuid}`, keys.writer!);
        await drainQueue(app);

        const result = await send("GET", `/v1/transcriptions/${created.json.uuid}/result`, keys.writer!);
        const again = await send("DELETE", `/v1/transcriptions/${created.json.uuid}`, keys.writer!);

        expect([result.status, result.json.code]).toEqual([409, "result_not_ready"]);
        expect([again.status, again.json.status, again.json.history.length]).toEqual([202, "canceled", 2]);
    });
});
