import { Injectable, type OnApplicationShutdown } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../../database/prisma.service";
import type { OrderIntakeDetails } from "../../types/queue/process-details.types";
import type { PendingIntake } from "../../types/orders/order-intake.types";

/** How many orders are written in one statement at most. */
const BATCH = 100;

/** How long the first order of a batch waits for others to join it. */
const WAIT_MS = 20;

/** The place in the queue of each order: cancellations and media first, since they unblock work already queued. */
const PRIORITY: Readonly<Record<OrderIntakeDetails["name"], number>> = { cancel_transcription: 1, provide_media: 2, transcribe_media: 10 };

/**
 * Writes the orders taken from the bus into the queue of the worker
 * (`ORDER_INTAKE`), as they came, so that the subscriber only records them and
 * acknowledges: the work an order means (requests, plans, cancellations) is
 * done by the worker, in batches. The orders that arrive together are written
 * with one statement; each one resolves once its row is committed, so the
 * message is acknowledged only after that. A delivery repeated by the broker
 * adds nothing: the row is named by the `uuid` of the order.
 */
@Injectable()
export class OrderIntake implements OnApplicationShutdown {
    private pending: PendingIntake[] = [];

    private timer: NodeJS.Timeout | null = null;

    private readonly writing = new Set<Promise<void>>();

    public constructor(private readonly prisma: PrismaService) {}

    /**
     * Records an order for the worker.
     *
     * @param details - The order, its name and the `uuid` of its envelope.
     * @returns Resolves once the order is stored.
     */
    public async accept(details: OrderIntakeDetails): Promise<void> {
        return await new Promise<void>((resolve, reject) => {
            this.pending.push({ details, resolve, reject });

            if (this.pending.length >= BATCH) void this.flush();
            else this.timer ??= setTimeout(() => void this.flush(), WAIT_MS);
        });
    }

    /**
     * Writes every order still pending and waits for the writes under way.
     * Called once the consumer has stopped, so that nothing arrives after it.
     */
    public async drain(): Promise<void> {
        while (this.pending.length > 0) await this.flush();

        await Promise.all([...this.writing]);
    }

    /**
     * Writes what is still pending before the process stops.
     */
    public async onApplicationShutdown(): Promise<void> {
        await this.drain();
    }

    private async flush(): Promise<void> {
        if (this.timer) clearTimeout(this.timer);
        this.timer = null;

        const batch = this.pending.splice(0, BATCH);

        if (batch.length === 0) return;
        if (this.pending.length > 0) this.timer = setTimeout(() => void this.flush(), 0);

        const writing = this.write(batch);

        this.writing.add(writing);

        try {
            await writing;
        } finally {
            this.writing.delete(writing);
        }
    }

    /**
     * Writes a batch of orders and tells each one how it went. When the
     * statement fails, each order is written alone, so that one order the
     * database refuses fails only itself, never the others it came with.
     *
     * Raw SQL for efficiency: one statement for every order of the batch, and
     * a repeated delivery is skipped by the unique key.
     *
     * @param batch - The orders.
     */
    private async write(batch: readonly PendingIntake[]): Promise<void> {
        try {
            const rows = batch.map(({ details }) => Prisma.sql`(
                'ORDER_INTAKE'::"operations"."ProcessType", 'PENDING'::"operations"."ProcessStatus", ${JSON.stringify(details)}::jsonb,
                ${PRIORITY[details.name]}, ${`ORDER_INTAKE|${details.orderUuid}`}, now(), now(), now()
            )`);

            await this.prisma.$executeRaw(Prisma.sql`
                INSERT INTO "operations"."process_queue" ("type", "status", "details", "priority", "dedupe_key", "available_at", "created_at", "updated_at")
                VALUES ${Prisma.join(rows)}
                ON CONFLICT ("dedupe_key") DO NOTHING`);

            for (const one of batch) one.resolve();
        } catch (error) {
            if (batch.length === 1) {
                batch[0]!.reject(error);

                return;
            }

            for (const one of batch) await this.write([one]);
        }
    }
}
