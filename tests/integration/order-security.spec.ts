import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { ConfigService } from "@nestjs/config";
import { connect, type Channel, type ChannelModel } from "amqplib";
import { ProcessType } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaService } from "../../src/database/prisma.service";
import { EventStores } from "../../src/modules/events/event-stores";
import { FieldSealer } from "../../src/modules/events/security/field-sealer";
import { MessageGuard } from "../../src/modules/events/security/message-guard";
import { MessageKeys } from "../../src/modules/events/security/message-keys";
import { MessageSigner } from "../../src/modules/events/security/message-signer";
import { OrderSubscriberService } from "../../src/modules/orders/order-subscriber.service";
import { OrderIntake } from "../../src/modules/orders/order-intake";
import { encryptionKeyFiles, signingKeyFiles } from "../support/message-keys";
import { drainQueue } from "../support/queue-drain";
import { createTestApplication, resetDatabase } from "../support/test-application";

const BROKER = process.env.TEST_RABBITMQ_URL ?? "amqp://guest:guest@127.0.0.1:57672";
const EXCHANGE = "events-order-security-test";
const NAMESPACE = "transcription";
const TYPE = `${NAMESPACE}.transcribe_media`;

describe("the security of the orders", () => {
    let app: NestFastifyApplication;
    let subscriber: OrderSubscriberService;
    let connection: ChannelModel;
    let channel: Channel;
    let queue: string;

    const signing = signingKeyFiles([TYPE]);
    const receiver = encryptionKeyFiles(NAMESPACE);
    const sender = new ConfigService({ EVENT_SIGNING_KEY_FILE: signing.privateKey, EVENT_RECIPIENT_KEYS_FILE: receiver.recipients });
    const senderKeys = new MessageKeys(sender);
    const signer = new MessageSigner(senderKeys);
    const sealer = new FieldSealer(senderKeys);

    const send = (payload: Record<string, unknown>, signed: boolean): void => {
        const messageId = String(payload.uuid);
        const headers = signed ? { ...signer.headersFor({ type: TYPE, messageId, payload }) } : {};

        channel.publish(EXCHANGE, TYPE, Buffer.from(JSON.stringify(payload)), { type: TYPE, messageId, contentType: "application/json", persistent: true, headers });
    };

    const order = (requestUuid: string, url: string) => ({
        uuid: randomUUID(),
        fired_at: new Date().toISOString(),
        request: { uuid: requestUuid, reference: "example-100001" },
        media: { url },
        options: { languages: ["es"] },
    });

    const settle = async (expected: number): Promise<void> => {
        const prisma = app.get(PrismaService);

        for (let wait = 0; wait < 50; wait++) {
            await drainQueue(app, [ProcessType.ORDER_INTAKE]);

            if ((await channel.checkQueue(queue)).messageCount === 0 && (await prisma.request.count()) >= expected) break;

            await new Promise((resolve) => setTimeout(resolve, 100));
        }

        await new Promise((resolve) => setTimeout(resolve, 500));
        await drainQueue(app, [ProcessType.ORDER_INTAKE]);
    };

    beforeAll(async () => {
        app = await createTestApplication();
        queue = `transcription.orders.security-${randomUUID().slice(0, 8)}`;

        const config = new ConfigService({
            ...Object.fromEntries(["MEDIA_ALLOWED_HOSTS", "ALLOW_PRIVATE_NETWORKS"].map((name) => [name, app.get(ConfigService).getOrThrow(name)])),
            RABBITMQ_URL: BROKER,
            EVENT_EXCHANGE: EXCHANGE,
            EVENT_NAMESPACE: NAMESPACE,
            EVENTS_ENABLED: true,
            EVENT_MAX_BYTES: 1024 * 1024,
            ORDER_QUEUE: queue,
            ORDER_PREFETCH: 4,
            ORDER_MAX_ATTEMPTS: 3,
            ORDER_RETRY_DELAY_MS: 200,
            RESILIENTMQ_METRICS_ENABLED: false,
            EVENT_SIGNATURE_CHECK: "require",
            EVENT_TRUSTED_KEYS_FILE: signing.trusted,
            EVENT_ENCRYPTION_CHECK: "require",
            EVENT_ENCRYPTION_KEY_FILE: receiver.privateKey,
        });

        subscriber = new OrderSubscriberService(config, new EventStores(config, app.get(PrismaService)), new MessageGuard(config, new MessageKeys(config)), new OrderIntake(app.get(PrismaService)));
        await subscriber.start();
        connection = await connect(BROKER);
        channel = await connection.createChannel();
    });

    afterAll(async () => {
        await subscriber.onApplicationShutdown();
        await channel.deleteQueue(queue);
        await channel.deleteQueue(`${queue}.retry`);
        await channel.deleteQueue(`${queue}.dead`);
        await connection.close();
        await app.close();
    });

    beforeEach(async () => {
        await resetDatabase(app);
    });

    it("takes a signed order whose address comes sealed, and stores the address opened", async () => {
        const requestUuid = randomUUID();
        const url = "https://media.example.org/grants/6b0f6c3e";
        const message = order(requestUuid, sealer.seal(url, NAMESPACE, TYPE, "media.url"));

        expect(message.media.url).toMatch(/^sealed:v1:/);
        send(message, true);
        await settle(1);

        expect(await app.get(PrismaService).request.findUniqueOrThrow({ where: { uuid: requestUuid } })).toMatchObject({ mediaUrl: url, mediaHost: "media.example.org" });
    });

    it("rejects an unsigned order, a signed one whose address comes in clear and one altered after signing", async () => {
        const sealed = (requestUuid: string) => order(requestUuid, sealer.seal("https://media.example.org/grants/a", NAMESPACE, TYPE, "media.url"));
        const altered = sealed(randomUUID());
        const headers = { ...signer.headersFor({ type: TYPE, messageId: altered.uuid, payload: altered }) };

        send(sealed(randomUUID()), false);
        send(order(randomUUID(), "https://media.example.org/a.mp4"), true);
        channel.publish(EXCHANGE, TYPE, Buffer.from(JSON.stringify({ ...altered, options: { languages: ["en"] } })), { type: TYPE, messageId: altered.uuid, contentType: "application/json", headers });
        await settle(0);

        expect(await app.get(PrismaService).request.count()).toBe(0);
        expect((await channel.checkQueue(`${queue}.dead`)).messageCount).toBe(0);
    });
});
