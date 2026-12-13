import { Module } from "@nestjs/common";
import { EventsModule } from "../events/events.module";
import { QueueModule } from "../queue/queue.module";
import { RequestLedger } from "./request-ledger";
import { RequestsService } from "./requests.service";

/** Requests: asking for, canceling and reading transcriptions, whatever way they arrive. */
@Module({
    imports: [EventsModule, QueueModule],
    providers: [RequestsService, RequestLedger],
    exports: [RequestsService, RequestLedger],
})
export class RequestsModule {}
