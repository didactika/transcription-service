import type { RequestStage, RequestWait } from "@prisma/client";
import type { FailureCode } from "./failure.types";

/**
 * Why a request moved, as its history keeps it: a failure code, or one of
 * the steps of the medium and of the cancellation.
 *
 * - `media_requested`: the requester was asked for the address of the medium.
 * - `media_provided`: the requester gave it.
 * - `media_expired`: the address stopped opening the medium; a new one was asked for.
 * - `canceled`: the requester canceled it.
 * - `canceled_before_arrival`: a cancellation arrived before the request.
 */
export type HistoryReason = FailureCode | "media_requested" | "media_provided" | "media_expired" | "canceled" | "canceled_before_arrival";

/** What a request is doing within its status, as the ledger writes it. */
export interface RequestProgress {
    /** The step within the status; null when the status has one step. */
    readonly stage: RequestStage | null;
    /** What it waits for; null while something is being done for it. */
    readonly waitingFor: RequestWait | null;
}

/** The address of a medium given with `provide_media`, checked. */
export interface GivenMedium {
    /** The request. */
    readonly uuid: string;
    /** The address. */
    readonly url: string;
    /** Its host. */
    readonly host: string;
    /** Its content type, when the order said it. */
    readonly contentType: string | null;
}
