import { RequestStatus } from "@prisma/client";
import type { SkipReason } from "../../types/transcription/skip-reason.types";

/** Why a job of a request was not done, from the status its request is in. */
export default class SkipReasons {
    /**
     * The reason of a job whose request is not where the job expects it.
     *
     * @param status - The status of the request, or null when it no longer exists.
     * @returns The reason.
     */
    public static of(status: RequestStatus | null | undefined): SkipReason {
        if (status === RequestStatus.CANCELED) return "request_canceled";
        if (status === RequestStatus.FAILED || status === RequestStatus.REJECTED) return "request_failed";

        return "request_ended";
    }
}
