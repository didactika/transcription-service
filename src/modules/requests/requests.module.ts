import { Module } from "@nestjs/common";
import { EventsModule } from "../events/events.module";
import { QueueModule } from "../queue/queue.module";
import { OrderIntakeRunner } from "./order-intake.runner";
import { RequestLedger } from "./request-ledger";
import { RequestsService } from "./requests.service";

/** Requests: asking for, canceling and reading transcriptions, whatever way they arrive. */
@Module({
    imports: [EventsModule, QueueModule],
    providers: [RequestsService, RequestLedger, OrderIntakeRunner],
    exports: [RequestsService, RequestLedger, OrderIntakeRunner],
})
export class RequestsModule {}
