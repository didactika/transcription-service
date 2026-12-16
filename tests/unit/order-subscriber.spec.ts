import type { ConfigService } from "@nestjs/config";
import { describe, expect, it } from "vitest";
import type { EventStores } from "../../src/modules/events/event-stores";
import type { MessageGuard } from "../../src/modules/events/security/message-guard";
import type { OrderIntake } from "../../src/modules/orders/order-intake";
import { OrderSubscriberService } from "../../src/modules/orders/order-subscriber.service";

describe("the subscriber of the orders", () => {
    it("stops the consumer before it writes the orders in hand, then the metrics, once however often it is stopped", async () => {
        const steps: string[] = [];
        const stores = { flushMetrics: async () => await Promise.resolve(steps.push("metrics")) } as unknown as EventStores;
        const intake = { drain: async () => await Promise.resolve(steps.push("intake")) } as unknown as OrderIntake;
        const subscriber = new OrderSubscriberService({} as ConfigService, stores, {} as MessageGuard, intake);

        (subscriber as unknown as { consumer: { stop(): Promise<void> } }).consumer = {
            stop: async () => {
                await new Promise((resolve) => setTimeout(resolve, 20));
                steps.push("consumer");
            },
        };

        await Promise.all([subscriber.stop(), subscriber.onApplicationShutdown()]);
        await subscriber.stop();

        expect(steps).toEqual(["consumer", "intake", "metrics"]);
    });
});
