import { Module } from "@nestjs/common";
import { EngineModule } from "../engine/engine.module";
import { EventsModule } from "../events/events.module";
import { QueueModule } from "../queue/queue.module";
import { RequestsModule } from "../requests/requests.module";
import { AssemblyRunner } from "./assembly.runner";
import { MediaReleaseRunner } from "./media-release.runner";
import { PlanRunner } from "./plan.runner";
import { WindowRunner } from "./window.runner";

/** The jobs of a transcription: plan, windows, assembly and the release of the medium. */
@Module({
    imports: [EngineModule, EventsModule, QueueModule, RequestsModule],
    providers: [PlanRunner, WindowRunner, AssemblyRunner, MediaReleaseRunner],
    exports: [PlanRunner, WindowRunner, AssemblyRunner, MediaReleaseRunner, RequestsModule],
})
export class TranscriptionModule {}
