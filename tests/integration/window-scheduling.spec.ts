import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { ProcessStatus, ProcessType, type Prisma } from "@prisma/client";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { PrismaService } from "../../src/database/prisma.service";
import { EngineClient } from "../../src/modules/engine/engine.client";
import { EngineScheduling } from "../../src/modules/engine/engine-scheduling";
import { ProcessQueueService } from "../../src/modules/queue/process-queue.service";
import { ServiceWorker } from "../../src/modules/worker/service.worker";
import { FakeEngine } from "../support/fake-engine";
import { createTestApplication, resetDatabase, writeKeys } from "../support/test-application";
import type { TestKey } from "../support/types/test-application.types";

/** Made-up requests, in the order they arrived. */
const REQUESTS = [
    "a1000000-0000-4000-8000-000000000001",
    "a1000000-0000-4000-8000-000000000002",
    "a1000000-0000-4000-8000-000000000003",
    "a1000000-0000-4000-8000-000000000004",
    "a1000000-0000-4000-8000-000000000005",
];

describe("the share of the slots between requests", () => {
    const engine = new FakeEngine();
    let app: NestFastifyApplication;
    let prisma: PrismaService;
    let keys: Record<string, TestKey>;

    /**
     * Queues six windows for each request, all due, with the priority given.
     *
     * @param requests - The requests and the priority of their jobs.
     */
    const queue = async (requests: readonly { uuid: string; priority: number }[]): Promise<void> => {
        const rows: Prisma.ProcessQueueCreateManyInput[] = requests.flatMap(({ uuid, priority }) => Array.from({ length: 6 }, (_, index) => ({
            type: ProcessType.TRANSCRIPTION_WINDOW,
            status: ProcessStatus.PENDING,
            priority,
            dedupeKey: `TRANSCRIPTION_WINDOW|${uuid}|${index}`,
            details: { requestUuid: uuid, index },
            availableAt: new Date(Date.now() - 60_000),
        })));

        await prisma.processQueue.createMany({ data: rows });
    };

    /**
     * Claims as many windows as the engine has slots, as the worker does.
     *
     * @returns How many windows of each request were claimed, by request.
     */
    const claim = async (): Promise<Record<string, number>> => {
        const worker = app.get(ServiceWorker) as unknown as { claimCondition(type: ProcessType): Prisma.Sql };
        const free = 4 - await prisma.processQueue.count({ where: { status: ProcessStatus.PROCESSING } });
        const claimed = await app.get(ProcessQueueService).claim([ProcessType.TRANSCRIPTION_WINDOW], free, "test-worker", worker.claimCondition(ProcessType.TRANSCRIPTION_WINDOW));
        const counts: Record<string, number> = {};

        for (const one of claimed) {
            const uuid = (one.details as { requestUuid: string }).requestUuid;

            counts[uuid] = (counts[uuid] ?? 0) + 1;
        }

        return counts;
    };

    beforeAll(async () => {
        await engine.start();
        keys = await writeKeys([{ id: "operator", scopes: ["operations:read"] }]);
        app = await createTestApplication();
        prisma = app.get(PrismaService);
    });

    afterAll(async () => {
        vi.restoreAllMocks();
        await app.close();
        await engine.stop();
    });

    beforeEach(async () => {
        await resetDatabase(app);
        engine.reset();
        engine.slots = 4;
        await app.get(EngineClient).capacity();
        vi.restoreAllMocks();
    });

    it("gives one request every slot", async () => {
        await queue([{ uuid: REQUESTS[0]!, priority: 100 }]);

        expect(await claim()).toEqual({ [REQUESTS[0]!]: 4 });
    });

    it("shares four slots between two requests two and two", async () => {
        await queue([{ uuid: REQUESTS[0]!, priority: 100 }, { uuid: REQUESTS[1]!, priority: 100 }]);

        expect(await claim()).toEqual({ [REQUESTS[0]!]: 2, [REQUESTS[1]!]: 2 });
    });

    it("gives the extra slot of three requests to the one that comes first by priority, even if it arrived last", async () => {
        await queue([{ uuid: REQUESTS[0]!, priority: 100 }, { uuid: REQUESTS[1]!, priority: 100 }, { uuid: REQUESTS[2]!, priority: 10 }]);

        expect(await claim()).toEqual({ [REQUESTS[2]!]: 2, [REQUESTS[0]!]: 1, [REQUESTS[1]!]: 1 });
    });

    it("runs one window of each of the first four of five requests, and lets the fifth in as soon as one of them has no window left", async () => {
        await queue(REQUESTS.map((uuid, index) => ({ uuid, priority: 100 + index })));

        expect(await claim()).toEqual(Object.fromEntries(REQUESTS.slice(0, 4).map((uuid) => [uuid, 1])));

        await prisma.processQueue.updateMany({ where: { details: { path: ["requestUuid"], equals: REQUESTS[1] } }, data: { status: ProcessStatus.COMPLETED, dedupeKey: null } });

        expect(await claim()).toEqual({ [REQUESTS[4]!]: 1 });
    });

    it("keeps a share taken by the windows already running", async () => {
        await queue([{ uuid: REQUESTS[0]!, priority: 100 }]);

        expect(await claim()).toEqual({ [REQUESTS[0]!]: 4 });

        await queue([{ uuid: REQUESTS[1]!, priority: 100 }]);
        await prisma.processQueue.updateMany({ where: { status: ProcessStatus.PROCESSING, details: { path: ["index"], equals: 0 } }, data: { status: ProcessStatus.COMPLETED, dedupeKey: null } });
        await prisma.processQueue.updateMany({ where: { status: ProcessStatus.PROCESSING, details: { path: ["index"], equals: 1 } }, data: { status: ProcessStatus.COMPLETED, dedupeKey: null } });

        expect(await claim()).toEqual({ [REQUESTS[1]!]: 2 });
    });

    it("caps every request at WORKER_WINDOWS_PER_REQUEST when it is set", async () => {
        vi.spyOn(app.get(EngineScheduling), "limits").mockReturnValue({ slots: 4, windowsPerRequest: 1, preparedReserve: 4, pipelineRequests: 8 });
        await queue([{ uuid: REQUESTS[0]!, priority: 100 }, { uuid: REQUESTS[1]!, priority: 100 }]);

        expect(await claim()).toEqual({ [REQUESTS[0]!]: 1, [REQUESTS[1]!]: 1 });
    });

    it("shows the limits and the requests at each step with the capacity of the engine", async () => {
        const response = await app.inject({ method: "GET", url: "/v1/operations/engine", headers: keys.operator!.header });

        expect(response.json()).toMatchObject({
            slots: 4,
            downloads: 3,
            scheduling: { slots: 4, windows_per_request: null, prepared_reserve: 4, pipeline_requests: 8, now: { queued: 0, awaiting_media: 0, preparing: 0, prepared: 0, transcribing: 0, windows_running: 0 } },
        });
    });
});
