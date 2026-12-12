import type { Request, Transcript } from "@prisma/client";
import TranscriptParts from "../assembly/transcript-parts";
import type { HistoryEntry } from "./request-ledger";
import type { RequestOptions } from "./request.schemas";
import type { FailureBody, SegmentBody, TranscriptLanguageBody } from "../../types/events/event.types";
import type { TimedWord } from "../../types/transcription/transcription.types";

/** A request as the API shows it. */
export interface TranscriptionView {
    uuid: string;
    reference: string | null;
    priority: string;
    source: string;
    status: string;
    media: { host: string; content_type: string | null };
    options: RequestOptions;
    language: string | null;
    languages: TranscriptLanguageBody[];
    duration_seconds: number | null;
    speech_seconds: number | null;
    windows: { total: number; done: number };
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
        segments: SegmentBody[];
        words?: TimedWord[];
    };
    metrics: { compute_ms: number; models: Record<string, string> };
    expires_at: string;
}

/** Turns rows into what the API answers. */
export default class RequestViews {
    /**
     * A request as the API shows it.
     *
     * @param request - The row.
     * @returns The view.
     */
    public static transcription(request: Request): TranscriptionView {
        return {
            uuid: request.uuid,
            reference: request.reference,
            priority: request.priority,
            source: request.source,
            status: request.status.toLowerCase(),
            media: { host: request.mediaHost, content_type: request.mediaContentType },
            options: request.options as unknown as RequestOptions,
            language: request.language,
            languages: (request.languages ?? []) as unknown as TranscriptLanguageBody[],
            duration_seconds: request.durationMs === null ? null : request.durationMs / 1000,
            speech_seconds: request.speechMs === null ? null : request.speechMs / 1000,
            windows: { total: request.windowsTotal, done: request.windowsDone },
            failure: (request.failure ?? null) as unknown as FailureBody | null,
            history: request.history as unknown as HistoryEntry[],
            created_at: request.createdAt.toISOString(),
            started_at: request.startedAt?.toISOString() ?? null,
            finished_at: request.finishedAt?.toISOString() ?? null,
        };
    }

    /**
     * A result as the API gives it in JSON.
     *
     * @param request - The request.
     * @param transcript - Its result.
     * @param words - Whether to add the timed words.
     * @returns The view.
     */
    public static result(request: Request, transcript: Transcript, words: boolean): ResultView {
        return {
            request: { uuid: request.uuid, reference: request.reference },
            transcript: {
                language: transcript.language,
                languages: transcript.languages as unknown as TranscriptLanguageBody[],
                duration_seconds: transcript.durationMs / 1000,
                segment_count: transcript.segmentCount,
                sha256: transcript.sha256,
                bytes: transcript.bytes,
                segments: (transcript.segments as unknown as SegmentBody[]).map((segment) => TranscriptParts.canonical(segment)),
                ...(words ? { words: (transcript.words ?? []) as unknown as TimedWord[] } : {}),
            },
            metrics: { compute_ms: transcript.computeMs, models: transcript.models as unknown as Record<string, string> },
            expires_at: transcript.expiresAt.toISOString(),
        };
    }
}
