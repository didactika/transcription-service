import type { EngineCapacity } from "../engine/engine.types";
import type { SchedulingView } from "../engine/engine-scheduling.types";

/** A language the service transcribes, with the model that does it. */
export interface LanguageView {
    language: string;
    model: string;
}

/** The capacity of the engine as `GET /v1/operations/engine` shows it, with the scheduling of the service. */
export interface EngineCapacityView extends EngineCapacity {
    readonly scheduling: SchedulingView;
}
