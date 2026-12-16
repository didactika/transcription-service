import { ConfigService } from "@nestjs/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaService } from "../../src/database/prisma.service";
import { EventStores } from "../../src/modules/events/event-stores";

describe("the stores of the messages", () => {
    const prisma = new PrismaService();
    const settings = { EVENT_NAMESPACE: "service-test", RESILIENTMQ_METRICS_ENABLED: true };

    beforeAll(async () => {
        await prisma.onModuleInit();
    });

    afterAll(async () => {
        await prisma.onModuleDestroy();
    });

    it("read the runtime from the configuration, and keep metrics only for the processes that talk to the broker", async () => {
        const subscriber = await new EventStores(new ConfigService({ ...settings, RUNTIME_NAME: "subscriber" }), prisma).load();
        const worker = await new EventStores(new ConfigService({ ...settings, RUNTIME_NAME: "worker" }), prisma).load();

        expect(process.env.RUNTIME_NAME).toBeUndefined();
        expect(subscriber.metricsSink).toBeDefined();
        expect(worker.metricsSink).toBeUndefined();

        await subscriber.metricsSink?.flush();
    });
});
