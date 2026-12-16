import { Module } from "@nestjs/common";
import { EngineClient } from "./engine.client";
import { EngineScheduling } from "./engine-scheduling";

/** The client of the speech engine, and how the work is shared over its slots. */
@Module({
    providers: [EngineClient, EngineScheduling],
    exports: [EngineClient, EngineScheduling],
})
export class EngineModule {}
