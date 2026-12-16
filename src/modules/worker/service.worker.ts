import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { EngineCallStatus, Prisma, ProcessStatus, ProcessType, type ProcessQueue } from "@prisma/client";
import { activeClient, runTransaction } from "../../database/transaction-context";
import EngineCallKeys from "../engine/engine-call-keys";
import { EngineClient } from "../engine/engine.client";
import { EventOutbox } from "../events/event-outbox";
import { ProcessQueueService } from "../queue/process-queue.service";
import { RoutedWorker } from "../queue/routed.worker";
import FailureSides from "../requests/failure-sides";
import { OrderIntakeFailures } from "../requests/order-intake-failures";
import { OrderIntakeRunner } from "../requests/order-intake.runner";
import { PIPELINE_STATUSES, RequestLedger } from "../requests/request-ledger";
import { AssemblyRunner } from "../transcription/assembly.runner";
import { MediaReleaseRunner } from "../transcription/media-release.runner";
import { MediaRequests } from "../transcription/media-requests";
import { PlanRunner } from "../transcription/plan.runner";
import { WindowRunner } from "../transcription/window.runner";
import { RetentionRunner } from "./runners/retention.runner";
import type { OrderIntakeDetails, RequestJobDetails, RetentionCleanupDetails, TranscriptionWindowDetails } from "../../types/queue/process-details.types";
import type { ProcessRoutes, ProcessUpdate } from "../../types/queue/process-queue.types";

const RETENTION_TARGETS: readonly RetentionCleanupDetails["target"][] = [
    "finished_job",
    "failed_job",
    "engine_call",
    "audit_entry",
    "message",
    "received_message",
    "metric",
    "transcript",
    "request",
];

/** The jobs that belong to one request, whose failure fails the request. */
const REQUEST_JOBS: ReadonlySet<ProcessType> = new Set([
    ProcessType.TRANSCRIPTION_PLAN,
    ProcessType.TRANSCRIPTION_WINDOW,
    ProcessType.TRANSCRIPTION_ASSEMBLY,
]);

/**
 * The background worker: the plan, windows and assembly of every transcription,
 * the release of media and the retention sweep. Windows run as many at once as
 * the engine has slots, or `WORKER_CONCURRENCY` when it is set and smaller;
 * plans up to `WORKER_PLAN_CONCURRENCY`, never more than the slots either. The
 * slots come from the engine itself, which works them out from the cores and
 * the memory of its container.
 *
 * A job that ends in FAILED publishes `notification_generated` in the same
 * transaction that records the failure, and, when it belongs to a request,
 * fails the request and publishes `transcription_failed`; an order that could
 * not be applied fails the request it names.
 */
@Injectable()
export class ServiceWorker extends RoutedWorker {
    protected readonly name = "service-worker";

    protected readonly maxAttempts: number;

    protected readonly minIntervalMs: number;

    protected readonly maxIntervalMs: number;

    protected readonly routes: ProcessRoutes;

    private lastRetentionAt = 0;

    private lastMediaSweepAt = 0;

    public constructor(
        queue: ProcessQueueService,
        private readonly config: ConfigService,
        private readonly outbox: EventOutbox,
        private readonly ledger: RequestLedger,
        intake: OrderIntakeRunner,
        plan: PlanRunner,
        window: WindowRunner,
        assembly: AssemblyRunner,
        release: MediaReleaseRunner,
        retention: RetentionRunner,
        private readonly engine: EngineClient,
        private readonly media: MediaRequests,
        private readonly orderFailures: OrderIntakeFailures,
    ) {
        super(queue);

        const cap = config.getOrThrow<number>("WORKER_CONCURRENCY");
        const plans = config.getOrThrow<number>("WORKER_PLAN_CONCURRENCY");

        this.maxAttempts = config.getOrThrow<number>("WORKER_MAX_ATTEMPTS");
        this.minIntervalMs = config.getOrThrow<number>("WORKER_POLL_MIN_MS");
        this.maxIntervalMs = config.getOrThrow<number>("WORKER_POLL_MAX_MS");
        this.routes = {
            [ProcessType.ORDER_INTAKE]: { runner: intake, concurrency: 2 },
            [ProcessType.TRANSCRIPTION_PLAN]: { runner: plan, get concurrency() { return Math.min(plans, engine.prepareWidth); } },
            [ProcessType.TRANSCRIPTION_WINDOW]: { runner: window, get concurrency() { return cap > 0 ? Math.min(cap, engine.slots) : engine.slots; } },
            [ProcessType.TRANSCRIPTION_ASSEMBLY]: { runner: assembly, concurrency: 2 },
            [ProcessType.MEDIA_RELEASE]: { runner: release, concurrency: 2 },
            [ProcessType.RETENTION_CLEANUP]: { runner: retention, concurrency: 1 },
        };
    }

    /**
     * Writes the result of a job; a job that ran out of attempts also fails its
     * request and raises an alert, all in one transaction.
     *
     * @param process - The job.
     * @param update - What to write.
     */
    protected override async saveResult(process: ProcessQueue, update: ProcessUpdate): Promise<void> {
        if (update.status !== ProcessStatus.FAILED) {
            await super.saveResult(process, update);

            return;
        }

        if (process.type === ProcessType.ORDER_INTAKE) {
            await runTransaction(async () => {
                await super.saveResult(process, update);
                await this.orderFailures.settle((update.details ?? process.details) as unknown as OrderIntakeDetails, update.attempts);
            });

            return;
        }

        const details = (update.details ?? process.details) as unknown as Partial<TranscriptionWindowDetails> & Partial<RequestJobDetails>;
        const requestUuid = REQUEST_JOBS.has(process.type) ? details.requestUuid : undefined;
        const code = details.failureCode && FailureSides.isCode(details.failureCode) ? details.failureCode : "retries_exhausted";

        await runTransaction(async () => {
            await super.saveResult(process, update);

            const callKey = EngineCallKeys.ofJob(process);

            if (callKey) await activeClient().engineCall.updateMany({ where: { callKey, status: EngineCallStatus.retrying }, data: { status: EngineCallStatus.failed } });

            if (requestUuid) {
                await this.ledger.fail(requestUuid, {
                    reason_code: code,
                    message: "The transcription could not be completed after several attempts.",
                    retryable: true,
                    attempts: update.attempts,
                });
            }

            await this.outbox.record([{
                name: "notification_generated",
                body: {
                    notification: {
                        kind: "transcription_job_failed",
                        severity: "error",
                        details_version: 1,
                        details: {
                            job_type: process.type,
                            ...(requestUuid ? { request_uuid: requestUuid } : {}),
                            ...(typeof details.index === "number" ? { window: details.index } : {}),
                            reason_code: code,
                            attempts: update.attempts,
                        },
                    },
                },
            }]);
        });
    }

    /**
     * A plan of a request still waiting for its turn (`QUEUED`, asked for
     * through the API or by an order, with its medium or without it) lets a new
     * request into the pipeline, so it is claimed only while fewer requests are
     * in it than `WORKER_PIPELINE_REQUESTS` (three per slot of the engine by
     * default): waiting for their medium, being prepared, prepared or being
     * transcribed, and those whose plan was claimed and has not moved them yet.
     * That keeps the engine fed, as the next media are asked for and prepared
     * while the slots transcribe, without asking for more addresses than can be
     * read before their grants run out, nor preparing more audio than the cache
     * needs.
     *
     * One such plan is let in per claim, the first in the order of the queue
     * (the API before the bus, then by priority), so that one claim never lets
     * in more than the room the count saw. A plan of a request already let in
     * (being prepared, its medium given) is always claimable. The rest stay in
     * their place in the queue without being looked at.
     *
     * Raw SQL for correctness: the claim is one SQL statement, and the turn of
     * a request depends on other rows.
     *
     * @param type - The type of job.
     * @returns The condition on a candidate job.
     */
    protected override claimCondition(type: ProcessType): Prisma.Sql {
        if (type !== ProcessType.TRANSCRIPTION_PLAN) return Prisma.sql`TRUE`;

        const pipeline = Prisma.join(PIPELINE_STATUSES.map((status) => Prisma.sql`${status}::"transcription"."RequestStatus"`));

        return Prisma.sql`(
            NOT EXISTS (SELECT 1 FROM "transcription"."request" r WHERE r."uuid" = (candidate."details"->>'requestUuid')::uuid AND r."status" = 'QUEUED')
            OR (
                (SELECT count(*) FROM "transcription"."request" WHERE "status" IN (${pipeline}))
                + (SELECT count(*) FROM "operations"."process_queue" claimed
                   JOIN "transcription"."request" cr ON cr."uuid" = (claimed."details"->>'requestUuid')::uuid AND cr."status" = 'QUEUED'
                   WHERE claimed."type" = 'TRANSCRIPTION_PLAN' AND claimed."status" = 'PROCESSING') < ${this.pipelineRequests()}
                AND NOT EXISTS (
                    SELECT 1 FROM "operations"."process_queue" earlier
                    JOIN "transcription"."request" er ON er."uuid" = (earlier."details"->>'requestUuid')::uuid AND er."status" = 'QUEUED'
                    WHERE earlier."type" = 'TRANSCRIPTION_PLAN' AND earlier."status" IN ('PENDING', 'RETRYING') AND earlier."available_at" <= now()
                      AND (earlier."priority", earlier."available_at", earlier."id") < (candidate."priority", candidate."available_at", candidate."id"))
            )
        )`;
    }

    /**
     * How many requests may be in the pipeline at once.
     *
     * @returns `WORKER_PIPELINE_REQUESTS`, or three per slot of the engine when it is 0.
     */
    private pipelineRequests(): number {
        const fixed = this.config.getOrThrow<number>("WORKER_PIPELINE_REQUESTS");

        return fixed > 0 ? fixed : 3 * Math.max(1, this.engine.slots);
    }

    /**
     * Asks again, once a minute, for the media not given in time, and queues the
     * retention sweep every `RETENTION_INTERVAL_MS`.
     */
    protected override async onIdle(): Promise<void> {
        if (Date.now() - this.lastMediaSweepAt >= 60_000) {
            this.lastMediaSweepAt = Date.now();
            await this.media.sweep();
        }

        const every = this.config.getOrThrow<number>("RETENTION_INTERVAL_MS");

        if (Date.now() - this.lastRetentionAt < every) return;

        this.lastRetentionAt = Date.now();

        await this.queue.enqueueMany(ProcessType.RETENTION_CLEANUP, RETENTION_TARGETS.map((target) => ({ target })));
    }
}
