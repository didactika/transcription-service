import type { EngineOptions } from "../../types/engine/engine.types";
import type { RequestOptions } from "../../types/requests/requests.types";

/** The options of a request that its calls to the engine carry. */
export default class EngineCallOptions {
    /**
     * The options of a request as the engine takes them: the style of the
     * transcript and, when the request set it, the longest region. The client
     * sends only those that differ from what the engine does without them.
     *
     * @param options - The options as stored with the request.
     * @returns The options for the engine.
     */
    public static of(options: RequestOptions): EngineOptions {
        return {
            ...(options.transcript_mode ? { transcript_mode: options.transcript_mode } : {}),
            ...(options.region_max_seconds !== undefined ? { region_max_seconds: options.region_max_seconds } : {}),
        };
    }

    /**
     * Whether the options ask for anything every model does: \`verbatim\` and the
     * setting of the engine for regions. Only other options need checking.
     *
     * @param options - The options of a request.
     * @returns Whether they are the defaults.
     */
    public static areDefault(options: RequestOptions): boolean {
        return (options.transcript_mode ?? "verbatim") === "verbatim" && options.region_max_seconds === undefined;
    }
}
