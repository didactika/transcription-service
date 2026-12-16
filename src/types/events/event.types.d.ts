import type { FailureCode, FailureSide } from "../requests/failure.types";
import type { ReviewRange } from "../transcription/transcription.types";

/** What an event says of the request it belongs to; nothing else of the request travels. */
export interface RequestReferenceBody {
    /** The `request.uuid` of whoever asked. */
    uuid: string;
    /** The `request.reference` of whoever asked, when there was one. */
    reference?: string;
}

/** A language found in the speech, as the events report it. */
export interface DetectedLanguageBody {
    language: string;
    speech_seconds: number;
    share: number;
    confidence: number;
}

/** A language of a result, with whether a model transcribed it. */
export interface TranscriptLanguageBody extends DetectedLanguageBody {
    transcribed: boolean;
}

/** One segment of a result. */
export interface SegmentBody {
    start_ms: number;
    end_ms: number;
    text: string;
    language?: string;
}

/** The result in an event: the whole description and one ordered part of the segments. */
export interface TranscriptPartBody {
    language: string | null;
    languages: TranscriptLanguageBody[];
    duration_seconds: number;
    segment_count: number;
    sha256: string;
    bytes: number;
    /** Stretches of the medium left out of the segments, for review; empty when none was. */
    review: ReviewRange[];
    part: { index: number; count: number };
    segments: SegmentBody[];
}

/** Why a request could not be completed. */
export interface FailureBody {
    reason_code: FailureCode;
    /** Who has to act: `requester` for a rejected request, `service` for a failed one. */
    side: FailureSide;
    message: string;
    retryable: boolean;
    attempts: number;
}

/** Every event the service publishes, by name. */
export type ServiceEvent =
    | { name: "transcription_started"; body: { request: RequestReferenceBody; transcription: { duration_seconds: number; speech_seconds: number; windows_total: number } } }
    | { name: "language_detected"; body: { request: RequestReferenceBody; language: string; languages: DetectedLanguageBody[] } }
    | { name: "transcription_completed"; body: { request: RequestReferenceBody; transcript: TranscriptPartBody; metrics: { duration_ms: number; model: string | null } } }
    | { name: "transcription_failed"; body: { request: RequestReferenceBody; failure: FailureBody } }
    | { name: "transcription_canceled"; body: { request: RequestReferenceBody } }
    | { name: "media_requested"; body: { request: RequestReferenceBody; attempt: number } }
    | { name: "notification_generated"; body: { notification: { kind: string; severity: "warning" | "error"; details_version: number; details: Record<string, unknown> } } };
