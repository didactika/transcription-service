import { Module } from "@nestjs/common";
import { EventsModule } from "../events/events.module";
import { QueueModule } from "../queue/queue.module";
import { TranscriptionModule } from "../transcription/transcription.module";
import { RetentionRunner } from "./runners/retention.runner";
import { ServiceWorker } from "./service.worker";

/** The background worker and the jobs it runs. */
@Module({
    imports: [EventsModule, QueueModule, TranscriptionModule],
    providers: [ServiceWorker, RetentionRunner],
    exports: [ServiceWorker],
})
export class WorkerModule {}
