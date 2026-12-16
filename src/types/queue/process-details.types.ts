import type { ProcessType } from "@prisma/client";

/** What every job keeps, whatever its type. */
export interface ProcessDetailsBase {
    /** Why the last attempt did not finish it. */
    lastReason?: string;

    /** How many times the job waited without spending an attempt. */
    waits?: number;

    /** Why the job was deliberately not done. */
    skippedReason?: string;

    /** When the job started its current run of waits, as an ISO instant; waiting past the ceiling fails it. */
    waitingSince?: string;
}

/** A job about one request: its plan or its assembly. */
export interface RequestJobDetails extends ProcessDetailsBase {
    /** The `request.uuid` of the transcription. */
    requestUuid: string;
    /** The failure code the request gets if the job runs out of attempts. */
    failureCode?: string;
}

/** The transcription of one window of a request. */
export interface TranscriptionWindowDetails extends RequestJobDetails {
    /** Position of the window in the medium, from 0. */
    index: number;
}

/** An order taken from the bus, as it came, applied by the worker with others in one batch. */
export interface OrderIntakeDetails extends ProcessDetailsBase {
    /** The `uuid` of the envelope of the order: a delivery repeated by the broker adds nothing. */
    orderUuid: string;
    /** `transcribe_media`, `provide_media` or `cancel_transcription`. */
    name: "transcribe_media" | "provide_media" | "cancel_transcription";
    /** The order, validated. */
    order: Record<string, unknown>;
}

/** The release of a medium the engine keeps in its cache. */
export interface MediaReleaseDetails extends ProcessDetailsBase {
    /** The identifier the engine gave the medium. */
    mediaId: string;
}

/** One target swept past its retention. */
export interface RetentionCleanupDetails extends ProcessDetailsBase {
    target:
        | "finished_job"
        | "failed_job"
        | "engine_call"
        | "audit_entry"
        | "message"
        | "metric"
        | "received_message"
        | "transcript"
        | "request";
}

/** The details of each type of job. */
export interface ProcessDetailsByType {
    [ProcessType.ORDER_INTAKE]: OrderIntakeDetails;
    [ProcessType.TRANSCRIPTION_PLAN]: RequestJobDetails;
    [ProcessType.TRANSCRIPTION_WINDOW]: TranscriptionWindowDetails;
    [ProcessType.TRANSCRIPTION_ASSEMBLY]: RequestJobDetails;
    [ProcessType.MEDIA_RELEASE]: MediaReleaseDetails;
    [ProcessType.RETENTION_CLEANUP]: RetentionCleanupDetails;
}

/** The details of any job. */
export type ProcessDetails = ProcessDetailsByType[ProcessType];
