import EnvironmentValues from "./environment-values";
import type { EnvironmentSection } from "../../types/config/environment-section.types";

/**
 * How the work is shared over the slots of the engine: how many windows of
 * one request run at once, how many media are kept prepared ahead of the
 * slots and how many requests are let into the pipeline. The worker applies
 * them; the API shows them.
 */
export const SchedulingEnvironmentSchema: EnvironmentSection = {
    shape: {
        WORKER_PIPELINE_REQUESTS: EnvironmentValues.integer(0, 0, 1000),
        WORKER_PREPARED_RESERVE: EnvironmentValues.integer(0, 0, 1000),
        WORKER_WINDOWS_PER_REQUEST: EnvironmentValues.integer(0, 0, 256),
    },
};
