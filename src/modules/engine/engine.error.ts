/**
 * How a call to the engine went wrong, which decides what the job does next:
 *
 * - `busy`: the engine is full or is loading the model; the job waits without
 *   spending an attempt.
 * - `gone`: the engine no longer has the medium (it restarted or the cache
 *   expired); the medium is prepared again.
 * - `rejected`: the medium or the request is not acceptable; the request fails
 *   with the engine's code.
 * - `unavailable`: the engine failed or did not answer; the job is tried again.
 */
export type EngineErrorKind = "busy" | "gone" | "rejected" | "unavailable";

/** An answer of the engine that is not a success. */
export class EngineError extends Error {
    /**
     * @param kind - What the job should do about it.
     * @param code - The stable code of the engine (`media_unreachable`, `engine_full`…).
     * @param detail - What happened, without internal data.
     * @param retryable - Whether asking again, later or with a new address, may work.
     * @param retryAfterMs - How long the engine asked to wait, when it is busy.
     */
    public constructor(
        public readonly kind: EngineErrorKind,
        public readonly code: string,
        detail: string,
        public readonly retryable: boolean,
        public readonly retryAfterMs?: number,
    ) {
        super(detail);
        this.name = "EngineError";
    }
}
