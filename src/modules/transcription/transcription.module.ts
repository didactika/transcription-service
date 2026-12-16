import { Module } from "@nestjs/common";
import { EngineModule } from "../engine/engine.module";
import { EventsModule } from "../events/events.module";
import { QueueModule } from "../queue/queue.module";
import { RequestsModule } from "../requests/requests.module";
import { AssemblyRunner } from "./assembly.runner";
import { EngineAlerts } from "./engine-alerts";
import { EngineOutcomes } from "./engine-outcomes";
import { MediaReleaseRunner } from "./media-release.runner";
import { MediaRequests } from "./media-requests";
import { PlanRunner } from "./plan.runner";
import { WindowRunner } from "./window.runner";

/** The jobs of a transcription: plan, windows, assembly and the release of the medium. */
@Module({
    imports: [EngineModule, EventsModule, QueueModule, RequestsModule],
    providers: [PlanRunner, WindowRunner, AssemblyRunner, MediaReleaseRunner, MediaRequests, EngineOutcomes, EngineAlerts],
    exports: [PlanRunner, WindowRunner, AssemblyRunner, MediaReleaseRunner, MediaRequests, RequestsModule],
})
export class TranscriptionModule {}
