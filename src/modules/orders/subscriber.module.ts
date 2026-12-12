import { Module } from "@nestjs/common";
import { EventStores } from "../events/event-stores";
import { RequestsModule } from "../requests/requests.module";
import { OrderSubscriberService } from "./order-subscriber.service";

/** The subscriber runtime: the orders of the service, read from the bus. */
@Module({
    imports: [RequestsModule],
    providers: [EventStores, OrderSubscriberService],
    exports: [OrderSubscriberService],
})
export class SubscriberModule {}
