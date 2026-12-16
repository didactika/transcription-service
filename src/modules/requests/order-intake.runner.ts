import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Prisma, ProcessStatus, type ProcessQueue } from "@prisma/client";
import { inSavepoint } from "../../database/savepoint";
import { activeClient, runTransaction } from "../../database/transaction-context";
import RetryBackoffUtils from "../../shared/utils/retry-backoff.utils";
import { OrderIntakeFailures } from "./order-intake-failures";
import { RequestsService } from "./requests.service";
import type { CancelTranscriptionOrder, ProvideMediaOrder, TranscribeMediaOrder } from "../../types/requests/requests.types";
import type { OrderIntakeDetails } from "../../types/queue/process-details.types";
import type { ProcessOutcome, ProcessRunner } from "../../types/queue/process-queue.types";
import type { IntakeJob } from "../../types/orders/order-intake.types";

/** How many orders are applied in one batch at most. */
const BATCH = 200;

/**
 * `ORDER_INTAKE`: applies the orders the subscriber recorded, many at once.
 * The job claimed takes with it up to {@link BATCH} other orders waiting, in
 * the order of the queue (cancellations, then media, then new requests), and
 * applies them in one transaction: cancellations first, so an order canceled
 * in the same batch is not started; then the media given, which unblock
 * requests whose turn has come; then the new requests, created with one insert
 * and their plans with one more per priority.
 *
 * Each kind of order is applied together inside a savepoint. When that fails,
 * only its own writes are undone and its orders are applied one by one, each
 * in a savepoint of its own: an order that fails is tried again later on its
 * own row, which counts the attempt, and the others are applied. An order
 * that runs out of attempts fails its request with `transcription_failed`.
 */
@Injectable()
export class OrderIntakeRunner implements ProcessRunner {
    private readonly logger = new Logger(OrderIntakeRunner.name);

    public constructor(
        private readonly config: ConfigService,
        private readonly requests: RequestsService,
        private readonly failures: OrderIntakeFailures,
    ) {}

    /**
     * Runs the job and the orders it takes along.
     *
     * Raw SQL for correctness: the other orders of the batch are locked with
     * `FOR UPDATE SKIP LOCKED`, so two workers never apply the same one.
     *
     * @param process - The job claimed.
     * @returns How it went: a failure only when the order of the job itself failed.
     */
    public async run(process: ProcessQueue): Promise<ProcessOutcome> {
        const { applied, failed } = await runTransaction(async () => {
            const others = await activeClient().$queryRaw<Pick<ProcessQueue, "id" | "details" | "attempts">[]>(Prisma.sql`
                SELECT "id", "details", "attempts" FROM "operations"."process_queue"
                WHERE "type" = 'ORDER_INTAKE' AND "status" IN ('PENDING', 'RETRYING') AND "available_at" <= now() AND "id" <> ${process.id}
                ORDER BY "priority" ASC, "id" ASC
                LIMIT ${BATCH - 1}
                FOR UPDATE SKIP LOCKED`);
            const jobs: IntakeJob[] = [process, ...others].map((job) => ({ id: job.id, attempts: job.attempts, details: job.details as unknown as OrderIntakeDetails }));
            const of = (name: OrderIntakeDetails["name"]): IntakeJob[] => jobs.filter((one) => one.details.name === name);
            const errors = new Map<number, Error>();

            await this.apply("cancel_transcription", of("cancel_transcription"), errors, async (batch) => {
                await this.requests.cancelOrders(batch.map((one) => (one.details.order as unknown as CancelTranscriptionOrder).request.uuid));
            });
            await this.apply("provide_media", of("provide_media"), errors, async (batch) => {
                await this.requests.provideMedia(batch.map((one) => one.details.order as unknown as ProvideMediaOrder));
            });
            await this.apply("transcribe_media", of("transcribe_media"), errors, async (batch) => {
                await this.requests.submitOrders(batch.map((one) => one.details.order as unknown as TranscribeMediaOrder));
            });
            await this.settleOthers(jobs.slice(1), errors);

            return { applied: jobs.length - errors.size, failed: errors.get(process.id) };
        }, { maxWait: 10_000, timeout: 120_000 });

        if (failed) return { id: process.id, result: "retry", error: failed, reason: `${applied} other orders applied` };

        return { id: process.id, result: "succeeded", reason: `${applied} orders applied` };
    }

    /**
     * Applies the orders of one kind together, or one by one when together
     * they fail, each in a savepoint, and keeps the error of each order that
     * failed on its own.
     *
     * @param name - The kind of order, which names the savepoints.
     * @param jobs - Its orders.
     * @param errors - The errors of the orders that failed, by job.
     * @param work - What applies a batch of them.
     */
    private async apply(name: OrderIntakeDetails["name"], jobs: readonly IntakeJob[], errors: Map<number, Error>, work: (batch: readonly IntakeJob[]) => Promise<void>): Promise<void> {
        if (jobs.length === 0) return;

        const together = await inSavepoint(`intake_${name}`, async () => await work(jobs));

        if (together.ok) return;

        for (const job of jobs) {
            const alone = await inSavepoint(`intake_${name}_one`, async () => await work([job]));

            if (!alone.ok) {
                errors.set(job.id, alone.error);
                this.logger.warn(`The order ${name} of the job #${job.id} could not be applied: ${alone.error.message}`);
            }
        }
    }

    /**
     * Writes the outcome of the orders taken along, as the worker writes that
     * of the job it claimed: an order applied is completed and frees its key;
     * one that failed counts the attempt and is tried again later, or, once
     * out of attempts, fails and fails its request.
     *
     * Raw SQL for correctness: the next attempt is dated by the database
     * clock, the one the claim compares with.
     *
     * @param jobs - The orders taken along.
     * @param errors - The errors of the orders that failed, by job.
     */
    private async settleOthers(jobs: readonly IntakeJob[], errors: ReadonlyMap<number, Error>): Promise<void> {
        const done = jobs.filter((job) => !errors.has(job.id));

        if (done.length > 0) {
            await activeClient().processQueue.updateMany({
                where: { id: { in: done.map((job) => job.id) } },
                data: { status: ProcessStatus.COMPLETED, attempts: { increment: 1 }, dedupeKey: null, lockedBy: null, lockedAt: null, lastError: null },
            });
        }

        const maxAttempts = this.config.getOrThrow<number>("WORKER_MAX_ATTEMPTS");

        for (const job of jobs.filter((one) => errors.has(one.id))) {
            const attempts = job.attempts + 1;
            const error = errors.get(job.id)!;
            const lastError = `${error.name}: ${error.message}`.slice(0, 1000);

            if (attempts >= maxAttempts) {
                await activeClient().processQueue.update({ where: { id: job.id }, data: { status: ProcessStatus.FAILED, attempts, dedupeKey: null, lockedBy: null, lockedAt: null, lastError } });
                await this.failures.settle(job.details, attempts);

                continue;
            }

            await activeClient().$executeRaw(Prisma.sql`
                UPDATE "operations"."process_queue"
                SET "status" = 'RETRYING'::"operations"."ProcessStatus", "attempts" = ${attempts}, "last_error" = ${lastError},
                    "available_at" = now() + make_interval(secs => ${RetryBackoffUtils.delayMs(attempts) / 1000}),
                    "locked_by" = NULL, "locked_at" = NULL, "updated_at" = now()
                WHERE "id" = ${job.id}`);
        }
    }
}
