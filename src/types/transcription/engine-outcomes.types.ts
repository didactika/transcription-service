import type { RequestWait } from "@prisma/client";
import type { RequestJobDetails } from "../queue/process-details.types";
import type { ProcessOutcome } from "../queue/process-queue.types";
import type { FailureInput } from "../requests/failure.types";

/**
 * What a job does about an error of the engine: wait without spending an
 * attempt (saying what for), try again later, or end its request.
 */
export type EngineVerdict =
    | { readonly action: "wait"; readonly outcome: ProcessOutcome; readonly waitingFor: RequestWait }
    | { readonly action: "retry"; readonly outcome: ProcessOutcome }
    | { readonly action: "fail"; readonly failure: FailureInput };

/** The details of a job that calls the engine, with when it first found the engine not there. */
export interface EngineJobDetails extends RequestJobDetails {
    /** When this job first found the engine not answering, while it still does not; ISO 8601. */
    engineDownSince?: string;
}

/** An alert about the engine, raised at most once in a while by each process. */
export type EngineAlertKind = "engine_unauthorized" | "engine_unavailable";
