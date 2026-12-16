import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Prisma, type ProcessQueue } from "@prisma/client";
import { PrismaService } from "../../../database/prisma.service";
import type { RetentionCleanupDetails } from "../../../types/queue/process-details.types";
import type { ProcessOutcome, ProcessRunner } from "../../../types/queue/process-queue.types";

const BATCH = 5000;

/**
 * Deletes what has passed its retention, one target per job, in batches so that
 * no statement holds a large lock: finished jobs, calls to the engine, audit lines,
 * published and received messages, metrics, results past their `expires_at`
 * and finished requests past `RETENTION_REQUEST_DAYS`. A finished request
 * leaves a tombstone behind (its `uuid`, owner, status and end), so that an
 * order repeated with its `request.uuid` does not transcribe it again; the
 * tombstones go after `RETENTION_TOMBSTONE_DAYS`, with the same job.
 */
@Injectable()
export class RetentionRunner implements ProcessRunner {
    public constructor(
        private readonly config: ConfigService,
        private readonly prisma: PrismaService,
    ) {}

    /**
     * Runs the job.
     *
     * @param process - The job.
     * @returns How it went, with how many rows went.
     */
    public async run(process: ProcessQueue): Promise<ProcessOutcome> {
        const { target } = process.details as unknown as RetentionCleanupDetails;
        let removed = 0;

        for (const statement of this.statements(target)) {
            for (;;) {
                const count = await this.prisma.$executeRaw(statement);

                removed += count;

                if (count < BATCH) break;
            }
        }

        return { id: process.id, result: "succeeded", reason: `${removed} rows removed` };
    }

    /**
     * The statements that delete one batch of a target, each repeated until
     * nothing is left.
     *
     * @param target - The target.
     * @returns The statements.
     */
    private statements(target: RetentionCleanupDetails["target"]): Prisma.Sql[] {
        if (target !== "request") return [this.statement(target)];

        return [
            this.statement(target),
            Prisma.sql`DELETE FROM "transcription"."request_tombstone" WHERE "uuid" IN (SELECT "uuid" FROM "transcription"."request_tombstone" WHERE "created_at" < now() - make_interval(days => ${this.config.getOrThrow<number>("RETENTION_TOMBSTONE_DAYS")}) LIMIT ${BATCH})`,
        ];
    }

    /**
     * The statement that deletes one batch of a target. Raw SQL because Prisma
     * cannot limit a deletion, and an unlimited one on a large table would hold
     * its lock for minutes; every name is schema-qualified. The requests are
     * moved to their tombstones in the same statement that deletes them.
     *
     * @param target - The target.
     * @returns The statement.
     */
    private statement(target: RetentionCleanupDetails["target"]): Prisma.Sql {
        const days = (name: string): Prisma.Sql => Prisma.sql`now() - make_interval(days => ${this.config.getOrThrow<number>(name)})`;

        switch (target) {
            case "finished_job":
                return Prisma.sql`DELETE FROM "operations"."process_queue" WHERE "id" IN (SELECT "id" FROM "operations"."process_queue" WHERE "status" IN ('COMPLETED', 'CANCELED', 'SKIPPED') AND "updated_at" < ${days("RETENTION_FINISHED_JOB_DAYS")} LIMIT ${BATCH})`;
            case "failed_job":
                return Prisma.sql`DELETE FROM "operations"."process_queue" WHERE "id" IN (SELECT "id" FROM "operations"."process_queue" WHERE "status" IN ('FAILED', 'MISSING_INFORMATION') AND "updated_at" < ${days("RETENTION_FAILED_JOB_DAYS")} LIMIT ${BATCH})`;
            case "engine_call":
                return Prisma.sql`DELETE FROM "operations"."engine_call" WHERE "id" IN (SELECT "id" FROM "operations"."engine_call" WHERE "created_at" < ${days("RETENTION_ENGINE_CALL_DAYS")} LIMIT ${BATCH})`;
            case "audit_entry":
                return Prisma.sql`DELETE FROM "operations"."audit_log" WHERE "id" IN (SELECT "id" FROM "operations"."audit_log" WHERE "created_at" < ${days("RETENTION_AUDIT_DAYS")} LIMIT ${BATCH})`;
            case "message":
                return Prisma.sql`DELETE FROM "resilientmq"."outbox_events" WHERE "id" IN (SELECT "id" FROM "resilientmq"."outbox_events" WHERE "status" = 'PUBLISHED' AND "createdAt" < ${days("RETENTION_MESSAGE_DAYS")} LIMIT ${BATCH})`;
            case "metric":
                return Prisma.sql`DELETE FROM "resilientmq"."metric_events" WHERE "id" IN (SELECT "id" FROM "resilientmq"."metric_events" WHERE "createdAt" < ${days("RETENTION_METRIC_DAYS")} LIMIT ${BATCH})`;
            case "received_message":
                return Prisma.sql`DELETE FROM "resilientmq"."inbox_events" WHERE "id" IN (SELECT "id" FROM "resilientmq"."inbox_events" WHERE "status" = 'DONE' AND "createdAt" < ${days("RETENTION_MESSAGE_DAYS")} LIMIT ${BATCH})`;
            case "transcript":
                return Prisma.sql`DELETE FROM "transcription"."transcript" WHERE "request_uuid" IN (SELECT "request_uuid" FROM "transcription"."transcript" WHERE "expires_at" < now() LIMIT ${BATCH})`;
            case "request":
                return Prisma.sql`
                    WITH "gone" AS (
                        DELETE FROM "transcription"."request" WHERE "uuid" IN (
                            SELECT "uuid" FROM "transcription"."request"
                            WHERE "status" IN ('COMPLETED', 'REJECTED', 'FAILED', 'CANCELED') AND "finished_at" < ${days("RETENTION_REQUEST_DAYS")} LIMIT ${BATCH})
                        RETURNING "uuid", "owner", "status", "finished_at")
                    INSERT INTO "transcription"."request_tombstone" ("uuid", "owner", "status", "finished_at", "created_at")
                    SELECT "uuid", "owner", "status", "finished_at", now() FROM "gone"
                    ON CONFLICT ("uuid") DO NOTHING`;
        }
    }
}
