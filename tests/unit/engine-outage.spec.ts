import type { ConfigService } from "@nestjs/config";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PrismaService } from "../../src/database/prisma.service";
import { EngineClient } from "../../src/modules/engine/engine.client";
import { EngineError } from "../../src/modules/engine/engine.error";

describe("the client of the engine", () => {
    let server: http.Server;
    let base = "";
    const answer = (route: string, response: http.ServerResponse): void => {
        switch (route) {
            case "/refused":
                response.writeHead(401, { "content-type": "application/json" }).end(JSON.stringify({ code: "unauthorized", message: "A valid engine token is required" }));

                return;
            case "/loading":
                response.writeHead(409, { "content-type": "application/json" }).end(JSON.stringify({ code: "model_not_resident", message: "Loading" }));

                return;
            case "/slow": {
                response.writeHead(200, { "content-type": "application/json" });

                const drip = setInterval(() => response.write(" "), 100);

                response.on("close", () => clearInterval(drip));

                return;
            }
            default:
                return;
        }
    };

    beforeAll(async () => {
        server = http.createServer((request, response) => {
            const route = (request.url ?? "").replace(/^\/engine\/v1\/media\/[0-9a-f-]{36}/, "");

            request.resume();
            request.on("end", () => answer(route, response));
        });
        await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
        base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    });

    afterAll(async () => {
        server.closeAllConnections();
        await new Promise<void>((resolve) => server.close(() => resolve()));
    });

    const clientAt = (url: string, deadlineMs = 60_000): { client: EngineClient; rows: Map<string, Record<string, unknown>> } => {
        const values: Record<string, unknown> = {
            ENGINE_URL: url,
            ENGINE_TIMEOUT_MS: 2000,
            ENGINE_CALL_DEADLINE_MS: deadlineMs,
            ENGINE_BUSY_RETRY_MS: 2000,
            ENGINE_CAPACITY_REFRESH_MS: 60_000,
            ENGINE_TOKEN: "example-engine-token-0123456789abcdef",
        };
        const config = { getOrThrow: (name: string) => values[name], get: (name: string) => values[name] } as unknown as ConfigService;
        const rows = new Map<string, Record<string, unknown>>();
        const engineCall = {
            findUnique: async ({ where }: { where: { callKey: string } }) => await Promise.resolve(rows.get(where.callKey) ?? null),
            create: async ({ data }: { data: Record<string, unknown> }) => await Promise.resolve(rows.set(data.callKey as string, { ...data })),
            update: async ({ where, data }: { where: { callKey: string }; data: Record<string, unknown> }) => await Promise.resolve(rows.set(where.callKey, { ...rows.get(where.callKey), ...data })),
            updateMany: async ({ where, data }: { where: { callKey: string }; data: Record<string, unknown> }) => await Promise.resolve(rows.set(where.callKey, { ...rows.get(where.callKey), ...data })),
            deleteMany: async ({ where }: { where: { callKey: string } }) => await Promise.resolve(rows.delete(where.callKey)),
        };

        return { client: new EngineClient(config, { engineCall } as unknown as PrismaService), rows };
    };
    const media = "0d0f4a8e-3c55-4a43-9d57-6f6a1b2c3d4e";

    it("only waits for an engine that is not there, however long it lasts, and leaves no row of the call", async () => {
        const { client, rows } = clientAt("http://127.0.0.1:1");
        const error = await client.release(media).catch((caught: unknown) => caught);

        expect(error).toBeInstanceOf(EngineError);
        expect(error).toMatchObject({ kind: "unavailable", code: "engine_unavailable", transient: true, retryAfterMs: 5000 });
        expect(rows.size).toBe(0);
    });

    it("tells an engine that refuses the token apart from a medium that is not acceptable", async () => {
        const { client, rows } = clientAt(base);
        const answer = await (client as unknown as { call(operation: string, method: string, path: string, body: unknown, key: string | null): Promise<unknown> })
            .call("transcribe", "POST", `/engine/v1/media/${media}/refused`, {}, `transcribe:${media}:0`).catch((caught: unknown) => caught);

        expect(answer).toMatchObject({ kind: "unauthorized", code: "engine_unauthorized", retryAfterMs: 60_000 });
        expect(rows.size).toBe(0);
    });

    it("does not take a 409 for an engine that is full", async () => {
        const { client } = clientAt(base);
        const answer = await (client as unknown as { call(operation: string, method: string, path: string, body: unknown, key: string | null): Promise<unknown> })
            .call("transcribe", "POST", `/engine/v1/media/${media}/loading`, {}, null).catch((caught: unknown) => caught);

        expect(answer).toMatchObject({ kind: "rejected", code: "model_not_resident" });
    });

    it("gives up on a call that keeps answering past its deadline, and keeps its row retrying", async () => {
        const { client, rows } = clientAt(base, 1000);
        const started = Date.now();
        const answer = await (client as unknown as { call(operation: string, method: string, path: string, body: unknown, key: string | null): Promise<unknown> })
            .call("transcribe", "POST", `/engine/v1/media/${media}/slow`, {}, `transcribe:${media}:1`).catch((caught: unknown) => caught);

        expect(answer).toMatchObject({ kind: "unavailable", transient: false });
        expect((answer as Error).message).toContain("did not finish within 1000 ms");
        expect(Date.now() - started).toBeLessThan(5000);
        expect(rows.get(`transcribe:${media}:1`)).toMatchObject({ status: "retrying", attempts: 1 });
    });
});
