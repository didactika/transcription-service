import { RequestStatus } from "@prisma/client";
import type { FailureCode, FailureSide } from "../../types/requests/failure.types";

/** Every failure code, as `failure.reason_code` may tell it. */
const CODES: ReadonlySet<string> = new Set<FailureCode>([
    "media_unreachable",
    "media_access_denied",
    "media_host_not_allowed",
    "media_unsupported",
    "media_too_long",
    "language_unsupported",
    "option_unsupported",
    "engine_unavailable",
    "engine_rejected",
    "event_too_large",
    "retries_exhausted",
]);

/** The failure codes that only the requester can do something about. */
const REQUESTER: ReadonlySet<FailureCode> = new Set<FailureCode>([
    "media_unreachable",
    "media_access_denied",
    "media_host_not_allowed",
    "media_unsupported",
    "media_too_long",
    "language_unsupported",
    "option_unsupported",
]);

/**
 * Tells the side of a failure: a request whose medium, address or languages
 * are the problem is `REJECTED`, and only its requester can act; one that the
 * engine or the service could not finish is `FAILED`.
 */
export default class FailureSides {
    /**
     * Whether a code is one of the failure codes.
     *
     * @param code - A code, as the engine or a job gave it.
     * @returns Whether it is a {@link FailureCode}.
     */
    public static isCode(code: string): code is FailureCode {
        return CODES.has(code);
    }

    /**
     * The side of a failure.
     *
     * @param code - The failure code.
     * @returns `requester` or `service`.
     */
    public static of(code: FailureCode): FailureSide {
        return REQUESTER.has(code) ? "requester" : "service";
    }

    /**
     * The status a request ends in with a failure.
     *
     * @param code - The failure code.
     * @returns `REJECTED` or `FAILED`.
     */
    public static statusOf(code: FailureCode): RequestStatus {
        return FailureSides.of(code) === "requester" ? RequestStatus.REJECTED : RequestStatus.FAILED;
    }
}
