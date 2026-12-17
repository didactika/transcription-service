import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { RequestSource } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaService } from "../../src/database/prisma.service";
import { RequestsService } from "../../src/modules/requests/requests.service";
import { createTestApplication, resetDatabase } from "../support/test-application";

describe("a burst of requests on a small connection pool", () => {
    let app: NestFastifyApplication;

    beforeAll(async () => {
        process.env.DB_CONNECTION_LIMIT = "2";
        process.env.DB_POOL_TIMEOUT = "5";
        app = await createTestApplication();
        await resetDatabase(app);
    });

    afterAll(async () => {
        await app.close();
        delete process.env.DB_CONNECTION_LIMIT;
        delete process.env.DB_POOL_TIMEOUT;
    });

    it("takes more requests at once than the pool has connections, without waiting for a connection it already holds", async () => {
        const uuids = Array.from({ length: 12 }, () => randomUUID());
        const requester = { subject: "example-requester", source: RequestSource.api, seesAll: false };
        const results = await Promise.allSettled(uuids.map(async (uuid, index) => await app.get(RequestsService).submit(requester, {
            request: { uuid, priority: "normal" },
            media: { url: `https://media.example.org/burst-${index}.mp4` },
            options: { languages: [], word_timestamps: false, segmentation: {}, transcript_mode: "verbatim" },
        })));

        expect(results.filter((result) => result.status === "rejected")).toEqual([]);
        expect(await app.get(PrismaService).request.count({ where: { uuid: { in: uuids } } })).toBe(12);
    });
});
