import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { ProcessStatus, ProcessType } from "@prisma/client";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaService } from "../../src/database/prisma.service";
import { ProcessQueueService } from "../../src/modules/queue/process-queue.service";
import { ServiceWorker } from "../../src/modules/worker/service.worker";
import { drainQueue } from "../support/queue-drain";
import { createTestApplication, outboxEvents, resetDatabase } from "../support/test-application";

const REQUEST_UUID = "84655405-73b4-40cc-8774-c8105ffd94ce";

describe("the background work", () => {
    let app: NestFastifyApplication;

    beforeAll(async () => {
        app = await createTestApplication();
    });

    afterAll(async () => {
        await app.close();
    });

    beforeEach(async () => {
        await resetDatabase(app);
    });

    it("removes what passed its retention, in every target", async () => {
        const prisma = app.get(PrismaService);
        const old = new Date(Date.now() - 400 * 86_400_000);

        await prisma.$transaction([
            prisma.$executeRaw`SET LOCAL session_replication_role = replica`,
            prisma.processQueue.create({ data: { type: ProcessType.MEDIA_RELEASE, status: ProcessStatus.COMPLETED, details: { mediaId: "x" }, updatedAt: old } }),
            prisma.engineCall.create({ data: { operation: "prepare", status: "completed", createdAt: old } }),
            prisma.auditLog.create({ data: { subject: "key:admin", action: "request_transcription", target: "transcription", result: "ok", createdAt: old } }),
            prisma.request.create({ data: { uuid: REQUEST_UUID, source: "api", owner: "admin", mediaHost: "media.example.org", options: {}, status: "COMPLETED", history: [], finishedAt: old } }),
            prisma.request.create({ data: { uuid: "0d0f4a8e-3c55-4a43-9d57-6f6a1b2c3d4e", source: "api", owner: "admin", mediaHost: "media.example.org", options: {}, status: "COMPLETED", history: [], finishedAt: new Date() } }),
            prisma.transcript.create({ data: { requestUuid: "0d0f4a8e-3c55-4a43-9d57-6f6a1b2c3d4e", languages: [], durationMs: 0, segments: [], segmentCount: 0, sha256: "0".repeat(64), bytes: 2, models: {}, computeMs: 0, expiresAt: old } }),
            prisma.processQueue.createMany({ data: ["finished_job", "engine_call", "audit_entry", "transcript", "request"].map((target) => ({ type: ProcessType.RETENTION_CLEANUP, status: ProcessStatus.PENDING, details: { target } })) }),
        ]);

        await drainQueue(app, [ProcessType.RETENTION_CLEANUP]);

        expect(await prisma.engineCall.count()).toBe(0);
        expect(await prisma.auditLog.count({ where: { createdAt: old } })).toBe(0);
        expect(await prisma.processQueue.count({ where: { type: ProcessType.MEDIA_RELEASE } })).toBe(0);
        expect(await prisma.transcript.count()).toBe(0);
        expect(await prisma.request.findMany({ select: { uuid: true } })).toEqual([{ uuid: "0d0f4a8e-3c55-4a43-9d57-6f6a1b2c3d4e" }]);
    });

    it("does not queue the same work twice while it is unfinished", async () => {
        const service = app.get(ProcessQueueService);

        await service.enqueue(ProcessType.TRANSCRIPTION_WINDOW, { requestUuid: REQUEST_UUID, index: 3 });
        await service.enqueue(ProcessType.TRANSCRIPTION_WINDOW, { requestUuid: REQUEST_UUID, index: 3 });
        await service.enqueue(ProcessType.TRANSCRIPTION_WINDOW, { requestUuid: REQUEST_UUID, index: 4 });

        expect(await app.get(PrismaService).processQueue.count({ where: { type: ProcessType.TRANSCRIPTION_WINDOW } })).toBe(2);
    });

    it("fails the request and publishes notification_generated when one of its jobs ends in FAILED", async () => {
        const prisma = app.get(PrismaService);

        await prisma.request.create({ data: { uuid: REQUEST_UUID, reference: "example-100001", source: "api", owner: "admin", mediaHost: "media.example.org", mediaUrl: "https://media.example.org/a.mp4", options: {}, status: "TRANSCRIBING", history: [], mediaId: "6f1f2b5e-6c1e-4d5e-9f00-000000000001" } });

        await prisma.engineCall.create({ data: { callKey: `transcribe:${REQUEST_UUID}:2`, operation: "transcribe", status: "retrying", attempts: 6 } });
        await prisma.engineCall.create({ data: { callKey: `transcribe:${REQUEST_UUID}:1`, operation: "transcribe", status: "completed" } });

        const job = await prisma.processQueue.create({ data: { type: ProcessType.TRANSCRIPTION_WINDOW, status: ProcessStatus.PROCESSING, lockedBy: (app.get(ServiceWorker) as unknown as { workerId: string }).workerId, details: { requestUuid: REQUEST_UUID, index: 2, failureCode: "engine_unavailable" } } });
        const worker = app.get(ServiceWorker) as unknown as { saveResult(process: unknown, update: unknown): Promise<void> };

        await worker.saveResult(job, { id: job.id, status: ProcessStatus.FAILED, attempts: 6, details: job.details, lastError: "EngineError: The engine failed" });

        const events = await outboxEvents(app);
        const request = await prisma.request.findUniqueOrThrow({ where: { uuid: REQUEST_UUID } });

        expect(events.map((event) => event.name)).toEqual(["transcription_failed", "notification_generated"]);
        expect(events[0]!.payload).toMatchObject({ request: { uuid: REQUEST_UUID, reference: "example-100001" }, failure: { reason_code: "engine_unavailable", retryable: true, attempts: 6 } });
        expect(events[1]!.payload).toMatchObject({ notification: { kind: "transcription_job_failed", details: { job_type: "TRANSCRIPTION_WINDOW", request_uuid: REQUEST_UUID, window: 2, attempts: 6 } } });
        expect(request).toMatchObject({ status: "FAILED", mediaUrl: null });
        expect(await prisma.processQueue.count({ where: { type: ProcessType.MEDIA_RELEASE } })).toBe(1);
        expect((await prisma.engineCall.findMany({ orderBy: { callKey: "asc" } })).map((row) => [row.callKey, row.status, row.attempts])).toEqual([[`transcribe:${REQUEST_UUID}:1`, "completed", 1], [`transcribe:${REQUEST_UUID}:2`, "failed", 6]]);
    });

    it("only raises the alert when a job that belongs to no request fails", async () => {
        const prisma = app.get(PrismaService);
        const job = await prisma.processQueue.create({ data: { type: ProcessType.MEDIA_RELEASE, status: ProcessStatus.PROCESSING, lockedBy: (app.get(ServiceWorker) as unknown as { workerId: string }).workerId, details: { mediaId: "6f1f2b5e-6c1e-4d5e-9f00-000000000001" } } });

        await (app.get(ServiceWorker) as unknown as { saveResult(process: unknown, update: unknown): Promise<void> }).saveResult(job, { id: job.id, status: ProcessStatus.FAILED, attempts: 6, details: job.details });

        expect((await outboxEvents(app)).map((event) => event.name)).toEqual(["notification_generated"]);
    });

    it("gives up on a job that keeps asking to be tried again once it reaches the attempt ceiling", () => {
        const worker = app.get(ServiceWorker) as unknown as { maxAttempts: number; buildProcessUpdate(process: unknown, outcome: unknown): { status: ProcessStatus; attempts: number } };
        const job = (attempts: number) => ({ id: 1, type: ProcessType.RETENTION_CLEANUP, status: ProcessStatus.PROCESSING, attempts, details: {} });
        const retry = { id: 1, result: "retry", error: new Error("The service it calls failed") };

        expect(worker.buildProcessUpdate(job(0), retry)).toMatchObject({ status: ProcessStatus.RETRYING, attempts: 1 });
        expect(worker.buildProcessUpdate(job(worker.maxAttempts - 1), retry)).toMatchObject({ status: ProcessStatus.FAILED, attempts: worker.maxAttempts });
    });

    it("keeps no table for marks of deleted records, which it never wrote", async () => {
        const [row] = await app.get(PrismaService).$queryRaw<{ table: string | null }[]>`SELECT to_regclass('operations.deleted_record')::text AS "table"`;

        expect(row?.table).toBeNull();
    });
});
