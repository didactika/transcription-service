/**
 * Why a job of a request was deliberately not done, as `details.skippedReason`
 * says it.
 *
 * - `request_canceled`: its request was canceled.
 * - `request_failed`: its request failed or was rejected.
 * - `request_ended`: its request completed, was removed, or is past the step the job does.
 * - `window_gone`: the window no longer exists.
 */
export type SkipReason = "request_canceled" | "request_failed" | "request_ended" | "window_gone";
