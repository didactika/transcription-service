import type { ProcessQueue } from "@prisma/client";
import { EngineError } from "../engine/engine.error";
import type { RequestJobDetails } from "../../types/queue/process-details.types";
import type { ProcessOutcome } from "../../types/queue/process-queue.types";

/** The failure codes a request may end with, as the events tell them. */
export const FAILURE_CODES: ReadonlySet<string> = new Set([
    "media_unreachable",
    "media_access_denied",
    "media_host_not_allowed",
    "media_unsupported",
    "media_too_long",
    "language_unsupported",
    "engine_unavailable",
    "retries_exhausted",
]);

/** What a job does about an error of the engine. */
export type EngineVerdict =
    | { readonly action: "wait"; readonly outcome: ProcessOutcome }
    | { readonly action: "retry"; readonly outcome: ProcessOutcome }
    | { readonly action: "fail"; readonly code: string; readonly message: string; readonly retryable: boolean };

/**
 * Decides what a job does about an error of the engine: wait without spending
 * an attempt when the engine is full, try again when it failed or the medium
 * could not be reached for now, and fail the request when the medium is not
 * acceptable.
 */
export default class EngineOutcomes {
    /**
     * The verdict on an error.
     *
     * @param process - The job.
     * @param error - What went wrong.
     * @returns What to do.
     */
    public static judge(process: ProcessQueue, error: unknown): EngineVerdict {
        const details = process.details as unknown as RequestJobDetails;

        if (!(error instanceof EngineError)) {
            return { action: "retry", outcome: { id: process.id, result: "retry", error: error instanceof Error ? error : new Error(String(error)), newDetails: { ...details, failureCode: "engine_unavailable" } } };
        }

        if (error.kind === "busy") {
            return { action: "wait", outcome: { id: process.id, result: "notYet", reason: error.code, ...(error.retryAfterMs !== undefined ? { retryAfterMs: error.retryAfterMs } : {}) } };
        }

        const retryHere = error.kind === "unavailable" || (error.code === "media_unreachable" && error.retryable);

        if (retryHere) {
            const code = FAILURE_CODES.has(error.code) ? error.code : "engine_unavailable";

            return { action: "retry", outcome: { id: process.id, result: "retry", reason: error.code, error, newDetails: { ...details, failureCode: code } } };
        }

        if (FAILURE_CODES.has(error.code)) return { action: "fail", code: error.code, message: error.message, retryable: error.retryable };

        return { action: "retry", outcome: { id: process.id, result: "retry", reason: error.code, error, newDetails: { ...details, failureCode: "engine_unavailable" } } };
    }
}
