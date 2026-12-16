import { Injectable, Logger, type OnApplicationShutdown } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { IgnoredEventError, ResilientConsumer, type EventMessage, type EventProcessConfig } from "@resilientmq/core";
import { EventStores } from "../events/event-stores";
import { MessageGuard } from "../events/security/message-guard";
import { StorableInbox } from "../events/storable-inbox";
import StorableText from "../../shared/utils/storable-text.utils";
import ResilientMqLoggingAdapter from "../events/resilient-mq-logging.adapter";
import { CancelTranscriptionOrderSchema, ProvideMediaOrderSchema, TranscribeMediaOrderSchema } from "../requests/request.schemas";
import { OrderIntake } from "./order-intake";
import type { z } from "zod";
import type { OrderIntakeDetails } from "../../types/queue/process-details.types";

/** The orders the service takes, by name; the type of each is `<EVENT_NAMESPACE>.<name>`. */
export const ORDER_NAMES = ["transcribe_media", "provide_media", "cancel_transcription"] as const;

/**
 * Reads the orders `transcribe_media` and `cancel_transcription` from
 * `ORDER_QUEUE`, bound to `EVENT_EXCHANGE` with one exact routing key per order.
 * Each order is validated against its schema and stored through the inbox, so
 * a repeated delivery does nothing twice. An order that does not validate is
 * acknowledged and logged, never retried: it would fail the same way again.
 * An order whose storage fails goes to `ORDER_RETRY_QUEUE` and, after
 * `ORDER_MAX_ATTEMPTS`, to `ORDER_DEAD_LETTER_QUEUE`; unset, they are
 * `<ORDER_QUEUE>.retry` and `<ORDER_QUEUE>.dead`.
 */
@Injectable()
export class OrderSubscriberService implements OnApplicationShutdown {
    private readonly logger = new Logger(OrderSubscriberService.name);

    private consumer: ResilientConsumer | null = null;

    private starting: Promise<void> | null = null;

    private stopping: Promise<void> | null = null;

    public constructor(
        private readonly config: ConfigService,
        private readonly stores: EventStores,
        private readonly guard: MessageGuard,
        private readonly intake: OrderIntake,
    ) {}

    /**
     * Starts consuming, once: a second call while the first is under way waits
     * for it instead of opening a second consumer.
     */
    public async start(): Promise<void> {
        this.starting ??= this.open().catch((error: unknown) => {
            this.starting = null;

            throw error;
        });

        await this.starting;
    }

    /**
     * Stops in order: the consumer stops taking messages and lets those in
     * hand finish; then the orders they recorded are written; then the
     * metrics. Called by the entry point before it closes the database, and
     * again, doing nothing, by the shutdown of the application.
     */
    public async stop(): Promise<void> {
        this.stopping ??= this.close();

        await this.stopping;
    }

    /**
     * Stops when the application shuts down, if the entry point did not first.
     */
    public async onApplicationShutdown(): Promise<void> {
        await this.stop();
    }

    private async open(): Promise<void> {
        ResilientMqLoggingAdapter.configure();

        const stores = await this.stores.load();
        const url = new URL(this.config.getOrThrow<string>("RABBITMQ_URL"));
        const namespace = this.config.getOrThrow<string>("EVENT_NAMESPACE");
        const exchange = this.config.getOrThrow<string>("EVENT_EXCHANGE");
        const queue = this.config.getOrThrow<string>("ORDER_QUEUE");
        const consumer = new ResilientConsumer({
            connection: {
                protocol: url.protocol.replace(":", "") as "amqp" | "amqps",
                hostname: url.hostname,
                port: Number(url.port || (url.protocol === "amqps:" ? 5671 : 5672)),
                username: decodeURIComponent(url.username),
                password: decodeURIComponent(url.password),
                vhost: decodeURIComponent(url.pathname.replace(/^\//, "")) || "/",
            },
            consumeQueue: {
                queue,
                options: { durable: true, autoDelete: false },
                exchanges: ORDER_NAMES.map((name) => ({ name: exchange, type: "topic" as const, routingKey: `${namespace}.${name}`, options: { durable: true } })),
            },
            retryQueue: {
                queue: this.config.get<string>("ORDER_RETRY_QUEUE") ?? `${queue}.retry`,
                options: { durable: true },
                ttlMs: this.config.getOrThrow<number>("ORDER_RETRY_DELAY_MS"),
                maxAttempts: this.config.getOrThrow<number>("ORDER_MAX_ATTEMPTS"),
            },
            deadLetterQueue: { queue: this.config.get<string>("ORDER_DEAD_LETTER_QUEUE") ?? `${queue}.dead`, options: { durable: true } },
            prefetch: this.config.getOrThrow<number>("ORDER_PREFETCH"),
            processingTimeoutMs: 60_000,
            shutdownTimeoutMs: 15_000,
            ignoreUnknownEvents: true,
            middleware: [this.guard.middleware({ [`${namespace}.transcribe_media`]: ["media.url"], [`${namespace}.provide_media`]: ["media.url"] })],
            ...stores.consumerOptions,
            store: new StorableInbox(stores.consumerOptions.store),
            eventsToProcess: this.handlers(namespace),
        });

        await consumer.start();

        this.consumer = consumer;
        this.logger.log(`Taking orders from ${queue} on the exchange ${exchange}`);
    }

    private async close(): Promise<void> {
        await this.starting?.catch(() => undefined);

        const consumer = this.consumer;

        this.consumer = null;

        if (consumer) await consumer.stop();

        await this.intake.drain();
        await this.stores.flushMetrics();
    }

    /**
     * The handler of each order.
     *
     * @param namespace - The namespace of the orders.
     * @returns One handler per order.
     */
    public handlers(namespace: string): EventProcessConfig[] {
        return [
            {
                type: `${namespace}.transcribe_media`,
                handler: async (event: EventMessage) => {
                    await this.take("transcribe_media", this.parse(TranscribeMediaOrderSchema, event));
                },
            },
            {
                type: `${namespace}.provide_media`,
                handler: async (event: EventMessage) => {
                    await this.take("provide_media", this.parse(ProvideMediaOrderSchema, event));
                },
            },
            {
                type: `${namespace}.cancel_transcription`,
                handler: async (event: EventMessage) => {
                    await this.take("cancel_transcription", this.parse(CancelTranscriptionOrderSchema, event));
                },
            },
        ];
    }

    /**
     * Records a valid order for the worker, which applies it with others in a
     * batch. The message is acknowledged once the order is stored.
     *
     * @param name - The order.
     * @param order - The order, validated.
     */
    private async take(name: OrderIntakeDetails["name"], order: { uuid: string }): Promise<void> {
        await this.intake.accept({ orderUuid: order.uuid, name, order: order as unknown as Record<string, unknown> });
    }

    private parse<T extends z.ZodType>(schema: T, event: EventMessage): z.infer<T> {
        if (!StorableText.within(event.payload)) {
            this.logger.warn(`Ignored the order ${event.type ?? "(no type)"} ${event.messageId}: it holds a NUL character or broken UTF-16`);

            throw new IgnoredEventError("The order holds a NUL character or broken UTF-16, which cannot be stored");
        }

        const parsed = schema.safeParse(event.payload);

        if (parsed.success) return parsed.data;

        const problem = parsed.error.issues.slice(0, 3).map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`).join("; ");

        this.logger.warn(`Ignored the order ${event.type ?? "(no type)"} ${event.messageId}: ${problem}`);

        throw new IgnoredEventError(`The order does not follow its schema: ${problem}`);
    }
}
