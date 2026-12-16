import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Prisma, ProcessStatus } from "@prisma/client";
import { PrismaService } from "../../database/prisma.service";

const WINDOW_SECONDS = 3600;

/** How long the counts of the queue are reused: a scrape every few seconds reads the queue once. */
const QUEUE_CACHE_MS = 5000;

/** The statuses the queue is counted by: what waits, runs or failed. Finished work is left out, which keeps the count small. */
const COUNTED: readonly ProcessStatus[] = [ProcessStatus.PENDING, ProcessStatus.PROCESSING, ProcessStatus.RETRYING, ProcessStatus.FAILED];

/**
 * What an operator needs to see without opening the database: the queue by type
 * and status, the figures of the messaging library and the calls to other
 * systems, over the last hour.
 */
@Injectable()
export class OperationsService {
    private queueCache: { at: number; value: Promise<{ types: Record<string, unknown>[] }> } | null = null;

    public constructor(
        private readonly prisma: PrismaService,
        private readonly config: ConfigService,
    ) {}

    /**
     * The queue by type of job: only the jobs that wait, run or failed are
     * counted, and the counts are reused for five seconds.
     *
     * @returns Counters per type, and how long the oldest pending job has waited.
     */
    public async queue(): Promise<{ types: Record<string, unknown>[] }> {
        if (this.queueCache && Date.now() - this.queueCache.at < QUEUE_CACHE_MS) return await this.queueCache.value;

        const value = this.countQueue();

        this.queueCache = { at: Date.now(), value };
        value.catch(() => {
            this.queueCache = null;
        });

        return await value;
    }

    private async countQueue(): Promise<{ types: Record<string, unknown>[] }> {
        const rows = await this.prisma.processQueue.groupBy({ by: ["type", "status"], where: { status: { in: [...COUNTED] } }, _count: { _all: true }, _min: { availableAt: true } });
        const types = new Map<string, { type: string; pending: number; processing: number; retrying: number; failed: number; oldest_pending_seconds: number }>();

        for (const row of rows) {
            const entry = types.get(row.type) ?? { type: row.type, pending: 0, processing: 0, retrying: 0, failed: 0, oldest_pending_seconds: 0 };

            if (row.status === ProcessStatus.PENDING) {
                entry.pending += row._count._all;
                entry.oldest_pending_seconds = row._min.availableAt ? Math.max(0, Math.round((Date.now() - row._min.availableAt.getTime()) / 1000)) : 0;
            }

            if (row.status === ProcessStatus.PROCESSING) entry.processing += row._count._all;
            if (row.status === ProcessStatus.RETRYING) entry.retrying += row._count._all;
            if (row.status === ProcessStatus.FAILED) entry.failed += row._count._all;

            types.set(row.type, entry);
        }

        return { types: [...types.values()].sort((one, other) => one.type.localeCompare(other.type)) };
    }

    /**
     * The figures of the last hour.
     *
     * Raw SQL for the calls to the engine because the average reads
     * `durationMs` inside `details`, which Prisma cannot aggregate; they are
     * found by the index on `updated_at`. The figures of the messaging
     * library are read in the namespace of the service, which is what lets
     * the index on `(namespace, timestamp)` find the last hour instead of
     * reading every figure kept.
     *
     * @returns Messaging, queue and calls to the engine.
     */
    public async metrics(): Promise<Record<string, unknown>> {
        const since = new Date(Date.now() - WINDOW_SECONDS * 1000);
        const [metricRows, queue, calls] = await Promise.all([
            this.prisma.resilientMqMetricEvent.groupBy({ by: ["name"], where: { namespace: this.config.getOrThrow<string>("EVENT_NAMESPACE"), timestamp: { gte: since } }, _count: { _all: true } }),
            this.queue(),
            this.prisma.$queryRaw<{ operation: string; total: bigint; retrying: bigint; failed: bigint; average_ms: number | null }[]>(Prisma.sql`
                SELECT "operation",
                       count(*) AS "total",
                       count(*) FILTER (WHERE "status" = 'retrying') AS "retrying",
                       count(*) FILTER (WHERE "status" = 'failed') AS "failed",
                       avg(("details"->>'durationMs')::numeric)::float AS "average_ms"
                FROM "operations"."engine_call"
                WHERE "updated_at" >= ${since}
                GROUP BY 1
                ORDER BY 1`),
        ]);
        const metric = (names: string[]): number => metricRows.filter((row) => names.some((name) => row.name.includes(name))).reduce((sum, row) => sum + row._count._all, 0);

        return {
            messaging: {
                window_seconds: WINDOW_SECONDS,
                published: metric(["published", "publish_success"]),
                consumed: metric(["consumed", "processed"]),
                retried: metric(["retry", "retried"]),
                dead_lettered: metric(["dead"]),
                reconnections: metric(["reconnect"]),
            },
            queue: {
                pending: queue.types.reduce((sum, one) => sum + Number(one.pending), 0),
                processing: queue.types.reduce((sum, one) => sum + Number(one.processing), 0),
                failed: queue.types.reduce((sum, one) => sum + Number(one.failed), 0),
            },
            engine_calls: calls.map((row) => ({ operation: row.operation, total: Number(row.total), retrying: Number(row.retrying), failed: Number(row.failed), average_ms: Math.round(row.average_ms ?? 0) })),
        };
    }

    /**
     * The figures of the last hour in the text format of Prometheus.
     *
     * @returns The text.
     */
    public async prometheus(): Promise<string> {
        const metrics = await this.metrics();
        const lines: string[] = [];
        const messaging = metrics.messaging as Record<string, number>;
        const queue = metrics.queue as Record<string, number>;

        for (const [name, value] of Object.entries(messaging)) if (name !== "window_seconds") lines.push(`service_messages_${name}_last_hour ${value}`);
        for (const [name, value] of Object.entries(queue)) lines.push(`service_queue_${name} ${value}`);

        for (const call of metrics.engine_calls as { operation: string; total: number; retrying: number; failed: number; average_ms: number }[]) {
            lines.push(`service_engine_calls_last_hour{operation="${call.operation}"} ${call.total}`);
            lines.push(`service_engine_calls_retrying_last_hour{operation="${call.operation}"} ${call.retrying}`);
            lines.push(`service_engine_calls_failed_last_hour{operation="${call.operation}"} ${call.failed}`);
            lines.push(`service_engine_call_average_ms{operation="${call.operation}"} ${call.average_ms}`);
        }

        return `${lines.join("\n")}\n`;
    }

    /**
     * Whether the database answers.
     *
     * @returns Whether it does.
     */
    public async databaseReady(): Promise<boolean> {
        try {
            await this.prisma.$queryRaw`SELECT 1`;

            return true;
        } catch {
            return false;
        }
    }
}
