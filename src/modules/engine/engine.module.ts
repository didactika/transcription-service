import { Module } from "@nestjs/common";
import { EngineClient } from "./engine.client";

/** The client of the speech engine. */
@Module({
    providers: [EngineClient],
    exports: [EngineClient],
})
export class EngineModule {}
