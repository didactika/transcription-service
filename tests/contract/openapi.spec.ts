import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaService } from "../../src/database/prisma.service";
import { OpenApiContract } from "../support/contract";
import type { RecordedAnswer } from "../support/types/contract.types";
import { FakeEngine } from "../support/fake-engine";
import { drainQueue } from "../support/queue-drain";
import { createTestApplication, resetDatabase, writeKeys } from "../support/test-application";
import type { TestKey } from "../support/types/test-application.types";

describe("the OpenAPI contract", () => {
    const contract = new OpenApiContract();
    const engine = new FakeEngine();
    const answers: RecordedAnswer[] = [];
    let app: NestFastifyApplication;
    let admin: TestKey;
    let reader: TestKey;
    let stranger: TestKey;

    beforeAll(async () => {
        const keys = await writeKeys([{ id: "admin" }, { id: "reader", scopes: ["transcriptions:read"] }, { id: "stranger", scopes: ["transcriptions:read", "transcriptions:write"] }]);

        admin = keys.admin!;
        reader = keys.reader!;
        stranger = keys.stranger!;
        await engine.start();
        app = await createTestApplication();
        await resetDatabase(app);
    });

    afterAll(async () => {
        await app.close();
        await engine.stop();
    });

    const call = async (method: "GET" | "POST" | "DELETE", url: string, route: string, key: TestKey | null, body?: unknown): Promise<RecordedAnswer> => {
        const response = await app.inject({
            method,
            url,
            headers: { ...(key ? key.header : {}), ...(body !== undefined ? { "content-type": "application/json" } : {}) },
            payload: body === undefined ? undefined : JSON.stringify(body),
        });
        const contentType = String(response.headers["content-type"] ?? "");
        const answer = { method, route, status: response.statusCode, contentType, body: contentType.includes("json") && response.body ? JSON.parse(response.body) : response.body };

        answers.push(answer);

        return answer;
    };

    it("answers every operation as the contract describes", async () => {
        engine.scenarios.set("/lesson.mp4", FakeEngine.medium([["es", 1000, 20_000], ["en", 21_000, 30_000]]));

        const list = "/v1/transcriptions";
        const one = "/v1/transcriptions/{uuid}";
        const result = "/v1/transcriptions/{uuid}/result";
        const body = { request: { uuid: "5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11", reference: "batch-2026-12/item-0042" }, media: { url: "https://media.example.org/lesson.mp4" }, options: { word_timestamps: true } };

        await call("GET", "/health/live", "/health/live", null);
        await call("GET", "/health/ready", "/health/ready", null);
        await call("GET", list, list, null);
        await call("POST", list, list, reader, body);
        await call("POST", list, list, admin, { media: {} });
        await call("POST", list, list, admin, { media: { url: "https://media.example.net/a.mp4" } });
        await call("POST", list, list, admin, { media: { url: "https://media.example.org/lesson.mp4" }, options: { region_max_seconds: 40 } });
        await call("POST", list, list, admin, { request: { uuid: "0f3c2b8e-1d4a-4e6b-9a7c-3b5d8e2f1a60" }, media: { url: "https://media.example.org/lesson.mp4" }, options: { languages: ["es"], transcript_mode: "clean", region_max_seconds: 20 } });

        const created = await call("POST", list, list, admin, body);
        const uuid = (created.body as { uuid: string }).uuid;

        await call("POST", list, list, admin, body);
        await call("POST", list, list, stranger, body);
        await call("GET", `/v1/transcriptions/${uuid}/result`, result, admin);
        await drainQueue(app);
        await call("GET", `${list}?limit=10&status=completed&reference=batch-2026-12%2Fitem-0042`, list, admin);
        await call("GET", `${list}?cursor=eyJjcmVhdGVkX2F0IjoiMjA5OS0wMS0wMVQwMDowMDowMC4wMDBaIiwidXVpZCI6ImZmZmZmZmZmLWZmZmYtNGZmZi04ZmZmLWZmZmZmZmZmZmZmZiJ9&limit=1`, list, admin);
        await call("GET", `${list}?page=2&limit=1`, list, admin);
        await call("GET", `${list}?page=1&cursor=x`, list, admin);
        await call("GET", `/v1/transcriptions/${uuid}`, one, reader);
        await call("GET", "/v1/transcriptions/00000000-0000-4000-8000-000000000000", one, admin);
        await call("GET", `/v1/transcriptions/${uuid}/result?words=true`, result, admin);
        await call("GET", `/v1/transcriptions/${uuid}/result?format=vtt`, result, admin);
        await call("GET", `/v1/transcriptions/${uuid}/result?format=srt`, result, admin);
        await call("GET", `/v1/transcriptions/${uuid}/result?format=text`, result, admin);
        await app.get(PrismaService).transcript.deleteMany();
        await call("GET", `/v1/transcriptions/${uuid}/result`, result, admin);
        await call("DELETE", `/v1/transcriptions/${uuid}`, one, admin);
        await call("DELETE", "/v1/transcriptions/00000000-0000-4000-8000-000000000000", one, admin);
        await call("GET", "/v1/languages", "/v1/languages", reader);
        for (const document of ["openapi.json", "openapi.yaml", "asyncapi.json", "asyncapi.yaml"]) {
            await call("GET", `/v1/${document}`, `/v1/${document}`, reader);
            await call("GET", `/v1/${document}`, `/v1/${document}`, null);
        }

        await call("GET", "/v1/operations/engine", "/v1/operations/engine", admin);
        await call("GET", "/v1/operations/engine", "/v1/operations/engine", reader);
        await call("GET", "/v1/operations/queue", "/v1/operations/queue", admin);
        await call("GET", "/v1/operations/metrics", "/v1/operations/metrics", admin);
        await engine.stop();
        await call("GET", "/v1/languages", "/v1/languages", reader);
        await engine.start();

        const problems = answers.flatMap((answer) => contract.check(answer));

        expect(answers.map((answer) => `${answer.method} ${answer.route} ${answer.status}`)).toContain("GET /v1/transcriptions/{uuid}/result 410");
        expect(answers.find((answer) => answer.status === 422 && (answer.body as { code?: string }).code === "option_unsupported")?.body).toMatchObject({ allowed: { transcript_mode: ["verbatim", "clean"], region_max_seconds: { min: 1, max: 35 } } });
        expect(problems).toEqual([]);
    });

    it("has every route of the service and no route the service lacks", () => {
        const served = new Set(answers.map((answer) => `${answer.method} ${answer.route}`));
        const declared = contract.operations();

        expect(declared.filter((operation) => !served.has(operation))).toEqual([]);
        expect([...served].filter((operation) => !declared.includes(operation))).toEqual([]);
    });
});
