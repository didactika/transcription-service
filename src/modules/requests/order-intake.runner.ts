import { Injectable } from "@nestjs/common";
import { Prisma, ProcessStatus, type ProcessQueue } from "@prisma/client";
import { activeClient, runTransaction } from "../../database/transaction-context";
import { RequestsService } from "./requests.service";
import type { CancelTranscriptionOrder, ProvideMediaOrder, TranscribeMediaOrder } from "../../types/requests/requests.types";
import type { OrderIntakeDetails } from "../../types/queue/process-details.types";
import type { ProcessOutcome, ProcessRunner } from "../../types/queue/process-queue.types";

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
 */
@Injectable()
export class OrderIntakeRunner implements ProcessRunner {
    public constructor(private readonly requests: RequestsService) {}

    /**
     * Runs the job and the orders it takes along.
     *
     * @param process - The job claimed.
     * @returns How it went.
     */
    public async run(process: ProcessQueue): Promise<ProcessOutcome> {
        const applied = await runTransaction(async () => {
            // Raw SQL for correctness: the other orders of the batch are locked with SKIP LOCKED so two workers never apply the same one.
            const others = await activeClient().$queryRaw<ProcessQueue[]>(Prisma.sql`
                SELECT "id", "details" FROM "operations"."process_queue"
                WHERE "type" = 'ORDER_INTAKE' AND "status" IN ('PENDING', 'RETRYING') AND "available_at" <= now() AND "id" <> ${process.id}
                ORDER BY "priority" ASC, "id" ASC
                LIMIT ${BATCH - 1}
                FOR UPDATE SKIP LOCKED`);
            const all = [process, ...others].map((job) => job.details as unknown as OrderIntakeDetails);
            const of = <T>(name: OrderIntakeDetails["name"]): T[] => all.filter((one) => one.name === name).map((one) => one.order as unknown as T);

            await this.requests.cancelOrders(of<CancelTranscriptionOrder>("cancel_transcription").map((order) => order.request.uuid));

            for (const order of of<ProvideMediaOrder>("provide_media")) await this.requests.provideMedia(order);

            await this.requests.submitOrders(of<TranscribeMediaOrder>("transcribe_media"));

            if (others.length > 0) {
                await activeClient().processQueue.updateMany({
                    where: { id: { in: others.map((job) => job.id) } },
                    data: { status: ProcessStatus.COMPLETED, attempts: { increment: 1 }, lockedBy: null, lockedAt: null },
                });
            }

            return all.length;
        }, { maxWait: 10_000, timeout: 120_000 });

        return { id: process.id, result: "succeeded", reason: `${applied} orders applied` };
    }
}
