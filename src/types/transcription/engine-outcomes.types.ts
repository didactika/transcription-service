import type { ProcessOutcome } from "../queue/process-queue.types";

/** What a job does about an error of the engine. */
export type EngineVerdict =
    | { readonly action: "wait"; readonly outcome: ProcessOutcome }
    | { readonly action: "retry"; readonly outcome: ProcessOutcome }
    | { readonly action: "fail"; readonly code: string; readonly message: string; readonly retryable: boolean };
