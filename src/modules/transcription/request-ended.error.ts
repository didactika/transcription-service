import type { SkipReason } from "../../types/transcription/skip-reason.types";

/** The request of a job ended while the job was about to call the engine: the call is not made. */
export class RequestEndedError extends Error {
    /**
     * @param reason - Why the job is not done.
     */
    public constructor(public readonly reason: SkipReason) {
        super(`The request ended: ${reason}`);
        this.name = "RequestEndedError";
    }
}
