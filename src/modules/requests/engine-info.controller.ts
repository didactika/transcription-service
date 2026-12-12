import { Controller, Get } from "@nestjs/common";
import { RequireScope } from "../auth/auth.decorators";
import { EngineClient, type EngineCapacity } from "../engine/engine.client";
import { EngineError } from "../engine/engine.error";
import { ProblemError } from "../../shared/http/problem.error";

/** A language the service transcribes, with the model that does it. */
export interface LanguageView {
    language: string;
    model: string;
}

/** What the speech engine can do now: its capacity, its models and its languages. */
@Controller("v1")
export class EngineInfoController {
    public constructor(private readonly engine: EngineClient) {}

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
     * The capacity of the engine: slots, threads, batch size, memory budget and models.
     *
     * @returns The capacity.
     */
    @Get("operations/engine")
    @RequireScope("operations:read")
    public async capacity(): Promise<EngineCapacity> {
        return await this.read();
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
