import type { EngineCallStatus, Prisma } from "@prisma/client";

/**
 * How a call to the engine went wrong, which decides what the job does next:
 *
 * - `busy`: the engine is full; the job waits without spending an attempt.
 * - `gone`: the engine no longer has the medium (it restarted or the cache
 *   expired); the medium is prepared again.
 * - `rejected`: the medium or the call is not acceptable; the request ends
 *   with the code of the engine, unless the engine says trying again may work.
 * - `unavailable`: the engine failed, did not answer in time, or is not there
 *   (`transient`); the job is tried again, or only waits while it is not there.
 * - `unauthorized`: the engine refuses the token of the service; the jobs wait
 *   for an operator without spending attempts.
 */
export type EngineErrorKind = "busy" | "gone" | "rejected" | "unavailable" | "unauthorized";

/** What a job may do around one call to the engine. */
export interface EngineCallHooks {
    /**
     * Runs once the call has its slot or lane, right before it is sent; what it
     * throws stops the call before it is made.
     */
    readonly onStart?: () => Promise<void>;
}

/** What `operations.engine_call` held for a call before an attempt that did not count. */
export interface EngineCallBefore {
    readonly status: EngineCallStatus;
    readonly attempts: number;
    readonly details: Prisma.JsonValue;
}
