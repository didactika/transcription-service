import { Controller, Get } from "@nestjs/common";
import { RequireScope } from "../auth/auth.decorators";
import { EngineClient } from "../engine/engine.client";
import { EngineScheduling } from "../engine/engine-scheduling";
import type { EngineCapacity } from "../../types/engine/engine.types";
import { EngineError } from "../engine/engine.error";
import { ProblemError } from "../../shared/http/problem.error";
import type { EngineCapacityView, LanguageView } from "../../types/requests/engine-info.types";

/** What the speech engine can do now: its capacity, its models and its languages. */
@Controller("v1")
export class EngineInfoController {
    public constructor(
        private readonly engine: EngineClient,
        private readonly scheduling: EngineScheduling,
    ) {}

    /**
     * The languages the service transcribes, each with its model.
     *
     * @returns The languages, in alphabetical order.
     */
    @Get("languages")
    @RequireScope("transcriptions:read")
    public async languages(): Promise<{ items: LanguageView[] }> {
        const capacity = await this.read();
        const items = new Map<string, string>();

        for (const model of capacity.models) for (const language of model.languages) if (!items.has(language)) items.set(language, model.name);

        return { items: [...items.entries()].sort(([one], [other]) => one.localeCompare(other)).map(([language, model]) => ({ language, model })) };
    }

    /**
     * The capacity of the engine (slots, lanes, threads, batch size, memory
     * budget and models) and how the work is shared over its slots: windows
     * per request, prepared reserve, pipeline and the requests at each step.
     *
     * @returns The capacity and the scheduling.
     */
    @Get("operations/engine")
    @RequireScope("operations:read")
    public async capacity(): Promise<EngineCapacityView> {
        const capacity = await this.read();

        return { ...capacity, scheduling: await this.scheduling.view() };
    }

    private async read(): Promise<EngineCapacity> {
        try {
            return await this.engine.capacity();
        } catch (error) {
            if (error instanceof EngineError) throw new ProblemError(503, "engine_unavailable", "The speech engine does not answer now.");

            throw error;
        }
    }
}
