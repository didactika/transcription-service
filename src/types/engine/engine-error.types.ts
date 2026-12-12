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
