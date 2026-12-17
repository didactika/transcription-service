import type { FailureBody } from "../events/event.types";

/**
 * Why a request ended without a result, as `failure.reason_code` tells it.
 *
 * - `media_unreachable`: the medium could not be read at its address, or its address never came.
 * - `media_access_denied`: the address no longer gives access, after every new address asked for.
 * - `media_host_not_allowed`: the address may not be read.
 * - `media_unsupported`: the medium has no audio that can be read.
 * - `media_too_long`: the medium is longer than the engine reads.
 * - `language_unsupported`: no model transcribes the languages of its speech.
 * - `option_unsupported`: a model that would transcribe it cannot do its options (a `clean` transcript, a `region_max_seconds` past its clip).
 * - `engine_unavailable`: the engine kept failing.
 * - `engine_rejected`: the engine refused the call of the service as not valid.
 * - `event_too_large`: the result does not fit in the events, whatever how it is cut.
 * - `retries_exhausted`: the work kept failing until it ran out of attempts.
 */
export type FailureCode =
    | "media_unreachable"
    | "media_access_denied"
    | "media_host_not_allowed"
    | "media_unsupported"
    | "media_too_long"
    | "language_unsupported"
    | "option_unsupported"
    | "engine_unavailable"
    | "engine_rejected"
    | "event_too_large"
    | "retries_exhausted";

/**
 * Who has to act for a request that ended without a result: the requester
 * (`REJECTED`: another address, another medium) or the service (`FAILED`).
 */
export type FailureSide = "requester" | "service";

/** A failure as whoever ends a request tells it; the ledger adds the side. */
export type FailureInput = Omit<FailureBody, "side">;
