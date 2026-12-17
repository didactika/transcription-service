import type { Request, RequestSource, RequestStage, RequestWait } from "@prisma/client";
import type { z } from "zod";
import type { CancelTranscriptionOrderSchema, OptionsSchema, ResultQuerySchema, ProvideMediaOrderSchema, TranscribeMediaOrderSchema, TranscriptionBodySchema, TranscriptionListQuerySchema, TranscriptModeSchema } from "../../modules/requests/request.schemas";
import type { FailureBody, SegmentBody, TranscriptLanguageBody } from "../events/event.types";
import type { ReviewRange, TimedWord } from "../transcription/transcription.types";
import type { HistoryEntry } from "./request-ledger.types";

/** What {@link TranscriptionBodySchema} accepts, once validated. */
export type TranscriptionBody = z.infer<typeof TranscriptionBodySchema>;

/** What {@link TranscribeMediaOrderSchema} accepts, once validated. */
export type TranscribeMediaOrder = z.infer<typeof TranscribeMediaOrderSchema>;

/** The order `provide_media`, as validated. */
export type ProvideMediaOrder = z.infer<typeof ProvideMediaOrderSchema>;

/** What {@link CancelTranscriptionOrderSchema} accepts, once validated. */
export type CancelTranscriptionOrder = z.infer<typeof CancelTranscriptionOrderSchema>;

/** What {@link TranscriptionListQuerySchema} accepts, once validated. */
export type TranscriptionListQuery = z.infer<typeof TranscriptionListQuerySchema>;

/** What {@link ResultQuerySchema} accepts, once validated. */
export type ResultQuery = z.infer<typeof ResultQuerySchema>;

/**
 * The options as they are stored with a request. A request stored before
 * `transcript_mode` existed has none, and reads as `verbatim`; an order never
 * sets `region_max_seconds`.
 */
export type RequestOptions = Omit<z.infer<typeof OptionsSchema>, "transcript_mode"> & { transcript_mode?: TranscriptMode };

/** The style of a transcript: `verbatim` keeps fillers, false starts and repetitions; `clean` leaves them out. */
export type TranscriptMode = z.infer<typeof TranscriptModeSchema>;

/** The options of a request as the API shows them: the style always told. */
export type OptionsView = z.infer<typeof OptionsSchema>;

/** A request as the API shows it. */
export interface TranscriptionView {
    uuid: string;
    reference: string | null;
    priority: string;
    source: string;
    status: string;
    /** The step within the status, when it has several. */
    stage: RequestStage | null;
    /** What it waits for, when nothing is being done for it. */
    waiting_for: RequestWait | null;
    /** Where the medium is, how many times its address was asked for and how many times the engine started reading it. */
    media: { host: string; content_type: string | null; requests: number; attempt: number };
    options: OptionsView;
    language: string | null;
    languages: TranscriptLanguageBody[];
    duration_seconds: number | null;
    speech_seconds: number | null;
    windows: { total: number; done: number; running: number };
    failure: FailureBody | null;
    history: HistoryEntry[];
    created_at: string;
    started_at: string | null;
    finished_at: string | null;
}

/** A result as `GET /v1/transcriptions/{uuid}/result` gives it in JSON. */
export interface ResultView {
    request: { uuid: string; reference: string | null };
    transcript: {
        language: string | null;
        languages: TranscriptLanguageBody[];
        duration_seconds: number;
        segment_count: number;
        sha256: string;
        bytes: number;
        /** Stretches of the medium left out of the segments, for review; empty when none was. */
        review: ReviewRange[];
        segments: SegmentBody[];
        words?: TimedWord[];
    };
    metrics: { compute_ms: number; models: Record<string, string> };
    expires_at: string;
}

/** Who asks: a caller of the API or the bus. */
export interface Requester {
    /** The subject of the credential, or `order` for the bus. */
    readonly subject: string;
    /** How the request arrived. */
    readonly source: RequestSource;
    /** Whether the requester may see the requests of everyone. */
    readonly seesAll: boolean;
}

/** A request after it was asked for. */
export interface Submission {
    readonly request: Request;
    /** False when the `request.uuid` already existed and nothing new was created. */
    readonly created: boolean;
}

/** A result written in one of the formats of the API. */
export interface RenderedResult {
    readonly contentType: string;
    readonly body: ResultView | string;
}
