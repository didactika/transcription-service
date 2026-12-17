import { randomUUID } from "node:crypto";
import Ajv2020 from "ajv/dist/2020";
import addFormats from "ajv-formats";
import { readFileSync } from "node:fs";
import path from "node:path";
import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { ProcessStatus, ProcessType } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { parse } from "yaml";
import { PrismaService } from "../../src/database/prisma.service";
import { CancelTranscriptionOrderSchema, ProvideMediaOrderSchema, TranscribeMediaOrderSchema } from "../../src/modules/requests/request.schemas";
import { RequestsService } from "../../src/modules/requests/requests.service";
import { ServiceWorker } from "../../src/modules/worker/service.worker";
import { FakeEngine } from "../support/fake-engine";
import { drainQueue } from "../support/queue-drain";
import { createTestApplication, outboxEvents, resetDatabase, writeKeys } from "../support/test-application";
import type { TestKey } from "../support/types/test-application.types";
import type { Json } from "../support/types/common.types";

describe("the AsyncAPI contract", () => {
    const document = parse(readFileSync(path.join(process.cwd(), "docs", "api", "asyncapi.yaml"), "utf8")) as Json;
    const components = document.components as Json;
    const messages = components.messages as Record<string, { name: string; tags: { $ref: string }[]; payload: Json; examples?: { payload: Json }[] }>;
    const ajv = new Ajv2020({ strict: false, allErrors: true });
    const engine = new FakeEngine();
    let app: NestFastifyApplication;
    let admin: TestKey;

    addFormats(ajv);
    ajv.addSchema({ $id: "contract", components });

    const rewrite = (node: unknown): unknown => {
        if (Array.isArray(node)) return node.map(rewrite);
        if (node === null || typeof node !== "object") return node;

        return Object.fromEntries(Object.entries(node as Json).map(([key, value]) => [key, key === "$ref" && typeof value === "string" ? `contract${value}` : rewrite(value)]));
    };
    const validatorOf = (name: string) => {
        const message = Object.values(messages).find((one) => one.name === name);

        if (!message) throw new Error(`${name} is not in the contract`);

        return ajv.compile(rewrite(message.payload) as Json);
    };
    const isEvent = (message: { tags: { $ref: string }[] }): boolean => message.tags.some((tag) => tag.$ref.endsWith("/event"));

    beforeAll(async () => {
        admin = (await writeKeys([{ id: "admin" }])).admin!;
        await engine.start();
        app = await createTestApplication();
        await resetDatabase(app);
    });

    afterAll(async () => {
        await app.close();
        await engine.stop();
    });

    it("validates its own examples", () => {
        for (const message of Object.values(messages)) {
            const validate = validatorOf(message.name);

            for (const example of message.examples ?? []) expect(validate(example.payload), `${message.name}: ${JSON.stringify(validate.errors)}`).toBe(true);
        }
    });

    it("takes every order example as the subscriber reads it", () => {
        for (const example of messages.TranscribeMedia!.examples ?? []) expect(TranscribeMediaOrderSchema.safeParse(example.payload).success).toBe(true);
        for (const example of messages.CancelTranscription!.examples ?? []) expect(CancelTranscriptionOrderSchema.safeParse(example.payload).success).toBe(true);
        for (const example of messages.ProvideMedia!.examples ?? []) expect(ProvideMediaOrderSchema.safeParse(example.payload).success).toBe(true);
    });

    it("describes every event the service publishes, as it publishes it", async () => {
        const ask = async (file: string, reference?: string) => {
            const response = await app.inject({ method: "POST", url: "/v1/transcriptions", headers: { ...admin.header, "content-type": "application/json" }, payload: JSON.stringify({ media: { url: `https://media.example.org${file}` }, ...(reference ? { request: { reference } } : {}) }) });

            return (JSON.parse(response.body) as { uuid: string }).uuid;
        };

        engine.scenarios.set("/two.mp4", FakeEngine.medium([["es", 0, 30_000], ["en", 31_000, 41_000]]));
        engine.scenarios.set("/silence.mp4", FakeEngine.medium([], 5000));
        engine.scenarios.set("/basque.mp4", FakeEngine.medium([["eu", 0, 30_000]]));
        engine.scenarios.set("/cancel.mp4", FakeEngine.medium([["es", 0, 30_000]]));
        engine.scenarios.set("/clean.mp4", FakeEngine.medium([["es", 0, 30_000]]));
        engine.modes = ["verbatim"];
        await ask("/two.mp4", "example-100001");
        await ask("/silence.mp4");
        await ask("/basque.mp4");

        const canceled = await ask("/cancel.mp4");

        await app.get(RequestsService).submitOrders([{ uuid: randomUUID(), fired_at: new Date().toISOString(), request: { uuid: randomUUID(), reference: "example-100002", priority: "low" }, media: {}, options: { languages: [], word_timestamps: false, segmentation: {} } }]);
        await app.get(RequestsService).submitOrders([{ uuid: randomUUID(), fired_at: new Date().toISOString(), request: { uuid: randomUUID(), reference: "example-100003", priority: "normal" }, media: { url: "https://media.example.org/clean.mp4" }, options: { languages: ["es"], word_timestamps: false, segmentation: {}, transcript_mode: "clean" } }]);

        await drainQueue(app, [ProcessType.TRANSCRIPTION_PLAN]);
        await app.inject({ method: "DELETE", url: `/v1/transcriptions/${canceled}`, headers: admin.header });
        await drainQueue(app);

        const prisma = app.get(PrismaService);
        const job = await prisma.processQueue.create({ data: { type: ProcessType.MEDIA_RELEASE, status: ProcessStatus.PROCESSING, lockedBy: (app.get(ServiceWorker) as unknown as { workerId: string }).workerId, details: { mediaId: "6f1f2b5e-6c1e-4d5e-9f00-000000000001" } } });

        await (app.get(ServiceWorker) as unknown as { saveResult(process: unknown, update: unknown): Promise<void> }).saveResult(job, { id: job.id, status: ProcessStatus.FAILED, attempts: 6, details: job.details });

        const events = await outboxEvents(app);
        const problems = events.flatMap((event) => {
            const validate = validatorOf(event.name);

            return validate(event.payload) ? [] : [`${event.name}: ${JSON.stringify(validate.errors)}`];
        });
        const published = new Set(events.map((event) => event.name));
        const declared = Object.values(messages).filter(isEvent).map((message) => message.name);

        expect(problems).toEqual([]);
        expect(events.find((event) => event.name === "transcription_failed" && (event.payload.failure as { reason_code: string }).reason_code === "option_unsupported")).toBeDefined();
        expect(declared.filter((name) => !published.has(name))).toEqual([]);
        expect([...published].filter((name) => !declared.includes(name))).toEqual([]);
    });
});
