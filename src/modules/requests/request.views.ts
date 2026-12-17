import type { Request, Transcript } from "@prisma/client";
import TranscriptParts from "../assembly/transcript-parts";
import type { HistoryEntry } from "../../types/requests/request-ledger.types";
import type { OptionsView, RequestOptions, ResultView, TranscriptionView } from "../../types/requests/requests.types";
import type { FailureBody, SegmentBody, TranscriptLanguageBody } from "../../types/events/event.types";
import type { ReviewRange, TimedWord } from "../../types/transcription/transcription.types";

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
            stage: request.stage,
            waiting_for: request.waitingFor,
            media: { host: request.mediaHost, content_type: request.mediaContentType, requests: request.mediaRequests, attempt: request.mediaAttempt },
            options: RequestViews.options(request.options as unknown as RequestOptions),
            language: request.language,
            languages: (request.languages ?? []) as unknown as TranscriptLanguageBody[],
            duration_seconds: request.durationMs === null ? null : request.durationMs / 1000,
            speech_seconds: request.speechMs === null ? null : request.speechMs / 1000,
            windows: { total: request.windowsTotal, done: request.windowsDone, running: request.windowsRunning },
            failure: (request.failure ?? null) as unknown as FailureBody | null,
            history: request.history as unknown as HistoryEntry[],
            created_at: request.createdAt.toISOString(),
            started_at: request.startedAt?.toISOString() ?? null,
            finished_at: request.finishedAt?.toISOString() ?? null,
        };
    }

    /**
     * The options of a request as the API shows them: a request stored before
     * `transcript_mode` existed was transcribed `verbatim`, and says so.
     *
     * @param options - The options as stored.
     * @returns The options.
     */
    public static options(options: RequestOptions): OptionsView {
        return { ...options, transcript_mode: options.transcript_mode ?? "verbatim" };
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
                review: transcript.review as unknown as ReviewRange[],
                segments: (transcript.segments as unknown as SegmentBody[]).map((segment) => TranscriptParts.canonical(segment)),
                ...(words ? { words: (transcript.words ?? []) as unknown as TimedWord[] } : {}),
            },
            metrics: { compute_ms: transcript.computeMs, models: transcript.models as unknown as Record<string, string> },
            expires_at: transcript.expiresAt.toISOString(),
        };
    }
}
