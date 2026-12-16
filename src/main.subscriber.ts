import "reflect-metadata";
import RuntimeContext from "./runtime/runtime-context";
import { OrderSubscriberService } from "./modules/orders/order-subscriber.service";

/**
 * The subscriber runtime: takes the orders `transcribe_media` and
 * `cancel_transcription` from the bus and stores them as requests. On a
 * signal it stops taking messages, writes the orders in hand and only then
 * closes the database.
 */
async function bootstrap(): Promise<void> {
    const context = await RuntimeContext.create("subscriber");

    const subscriber = context.get(OrderSubscriberService);

    await subscriber.start();
    await RuntimeContext.stopOn(["SIGINT", "SIGTERM"], async () => {
        await subscriber.stop();
        await context.close();
    });
}

RuntimeContext.run("Subscriber", bootstrap);
