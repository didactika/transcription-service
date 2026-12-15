import { Module } from "@nestjs/common";
import { EventStores } from "../events/event-stores";
import { EventsModule } from "../events/events.module";
import { RequestsModule } from "../requests/requests.module";
import { OrderIntake } from "./order-intake";
import { OrderSubscriberService } from "./order-subscriber.service";

/** The subscriber runtime: the orders of the service, read from the bus. */
@Module({
    imports: [EventsModule, RequestsModule],
    providers: [EventStores, OrderIntake, OrderSubscriberService],
    exports: [OrderSubscriberService],
})
export class SubscriberModule {}
