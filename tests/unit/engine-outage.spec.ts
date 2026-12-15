import type { ConfigService } from "@nestjs/config";
import { describe, expect, it } from "vitest";
import type { PrismaService } from "../../src/database/prisma.service";
import { EngineClient } from "../../src/modules/engine/engine.client";
import { EngineError } from "../../src/modules/engine/engine.error";

describe("an engine that does not answer", () => {
    const clientWith = (graceMs: number): { client: EngineClient; written: unknown[] } => {
        const values: Record<string, unknown> = {
            ENGINE_URL: "http://127.0.0.1:1",
            ENGINE_TIMEOUT_MS: 2000,
            ENGINE_BUSY_RETRY_MS: 2000,
            ENGINE_CAPACITY_REFRESH_MS: 60_000,
            ENGINE_UNAVAILABLE_GRACE_MS: graceMs,
            ENGINE_TOKEN: "example-engine-token-0123456789abcdef",
        };
        const config = { getOrThrow: (name: string) => values[name], get: (name: string) => values[name] } as unknown as ConfigService;
        const written: unknown[] = [];
        const prisma = { engineCall: { upsert: async (row: unknown) => await Promise.resolve(written.push(row)) } } as unknown as PrismaService;

        return { client: new EngineClient(config, prisma), written };
    };

    it("is only waited for, without writing the call, within its grace", async () => {
        const { client, written } = clientWith(300_000);
        const error = await client.release("0d0f4a8e-3c55-4a43-9d57-6f6a1b2c3d4e").catch((caught: unknown) => caught);

        expect(error).toBeInstanceOf(EngineError);
        expect(error).toMatchObject({ kind: "unavailable", code: "engine_unavailable", transient: true, retryAfterMs: 5000 });
        expect(written).toHaveLength(0);
    });

    it("is a failure, written and retried, once the grace is over", async () => {
        const { client, written } = clientWith(0);
        const error = await client.release("0d0f4a8e-3c55-4a43-9d57-6f6a1b2c3d4e").catch((caught: unknown) => caught);

        expect(error).toMatchObject({ kind: "unavailable", transient: false });
        expect(written).toEqual([expect.objectContaining({ where: { callKey: "release:0d0f4a8e-3c55-4a43-9d57-6f6a1b2c3d4e" }, create: expect.objectContaining({ status: "retrying" }) })]);
    });
});
