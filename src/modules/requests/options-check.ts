import { Injectable, Logger } from "@nestjs/common";
import { ProblemError } from "../../shared/http/problem.error";
import EngineCallOptions from "../engine/engine-call-options";
import { EngineClient } from "../engine/engine.client";
import { EngineError } from "../engine/engine.error";
import type { RequestOptions } from "../../types/requests/requests.types";

/**
 * Checks, before a request of the API is stored, that the models of the
 * engine can do its options: a `clean` transcript, a `region_max_seconds`
 * within their clip. What they can do lives in the catalogue of the engine,
 * which answers the check; nothing of it is shown otherwise. Requests with
 * the default options (`verbatim`, no `region_max_seconds`) are not checked:
 * every model does them.
 *
 * When the engine does not answer, the request is taken: the engine checks
 * the same options again before it reads the medium, and refuses them there,
 * so that the request ends `rejected` with `option_unsupported`. An option is
 * never ignored.
 */
@Injectable()
export class OptionsCheck {
    private readonly logger = new Logger(OptionsCheck.name);

    public constructor(private readonly engine: EngineClient) {}

    /**
     * Checks the options of a request.
     *
     * @param options - The options, validated.
     * @throws ProblemError 422 `option_unsupported`, with `allowed`: what may be sent instead.
     */
    public async verify(options: RequestOptions): Promise<void> {
        if (EngineCallOptions.areDefault(options)) return;

        try {
            await this.engine.checkOptions(options.languages, EngineCallOptions.of(options));
        } catch (error) {
            if (error instanceof EngineError && error.code === "option_unsupported") {
                throw new ProblemError(422, "option_unsupported", `${error.message}.`, error.allowed ? { allowed: error.allowed } : undefined);
            }

            this.logger.warn(`Could not check the options of a request with the engine; it is taken and the engine checks them before it reads the medium: ${error instanceof Error ? error.message : String(error)}`);
        }
    }
}
