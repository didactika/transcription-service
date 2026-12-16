import { z } from "zod";
import EnvironmentValues from "./environment-values";
import type { EnvironmentSection } from "../../types/config/environment-section.types";

/**
 * Where the speech engine is and how to reach it. The token is read from
 * `ENGINE_TOKEN_FILE` when it is set, otherwise from `ENGINE_TOKEN`.
 */
export const EngineEnvironmentSchema: EnvironmentSection = {
    shape: {
        ENGINE_URL: z.url({ protocol: /^https?$/ }).default("http://engine:8090"),
        ENGINE_TOKEN: z.string().optional(),
        ENGINE_TOKEN_FILE: z.string().optional(),
        ENGINE_TIMEOUT_MS: EnvironmentValues.integer(30 * 60 * 1000, 1000),
        ENGINE_CALL_DEADLINE_MS: EnvironmentValues.integer(2 * 60 * 60 * 1000, 1000),
        ENGINE_BUSY_RETRY_MS: EnvironmentValues.integer(2000, 100),
        ENGINE_CAPACITY_REFRESH_MS: EnvironmentValues.integer(60_000, 1000),
        ENGINE_UNAVAILABLE_GRACE_MS: EnvironmentValues.integer(300_000, 0),
    },
};
