import type { ProcessType } from "@prisma/client";

/** What every job keeps, whatever its type. */
export interface ProcessDetailsBase {
    /** Why the last attempt did not finish it. */
    lastReason?: string;

    /** How many times the job waited without spending an attempt. */
    waits?: number;

    /** Why the job was deliberately not done. */
    skippedReason?: string;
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
        | "outbound_call"
        | "audit_entry"
        | "message"
        | "metric"
        | "deleted_record"
        | "received_message"
        | "transcript"
        | "request";
}

/** The details of each type of job. */
export interface ProcessDetailsByType {
    [ProcessType.TRANSCRIPTION_PLAN]: RequestJobDetails;
    [ProcessType.TRANSCRIPTION_WINDOW]: TranscriptionWindowDetails;
    [ProcessType.TRANSCRIPTION_ASSEMBLY]: RequestJobDetails;
    [ProcessType.MEDIA_RELEASE]: MediaReleaseDetails;
    [ProcessType.RETENTION_CLEANUP]: RetentionCleanupDetails;
}

/** The details of any job. */
export type ProcessDetails = ProcessDetailsByType[ProcessType];
