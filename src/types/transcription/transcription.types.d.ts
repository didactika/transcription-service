/** A stretch of speech found by the engine, with its language. */
export interface SpeechRegion {
    readonly start_ms: number;
    readonly end_ms: number;
    readonly language: string | null;
    readonly confidence: number;
}

/** A language of a medium, as the engine and the events report it. */
export interface MediumLanguage {
    readonly language: string;
    readonly speech_ms: number;
    readonly share: number;
    readonly confidence: number;
    readonly supported: boolean;
}

/** What the engine answers when it prepares a medium. */
export interface PreparedMedium {
    readonly media_id: string;
    readonly duration_ms: number;
    readonly speech_ms: number;
    readonly regions: readonly SpeechRegion[];
    readonly languages: readonly MediumLanguage[];
}

/** A word with its times, in milliseconds from the start of the medium. */
export interface TimedWord {
    readonly start_ms: number;
    readonly end_ms: number;
    readonly text: string;
    readonly language: string;
}

/** Why a stretch of a result was left for review. */
export type ReviewReason = "repetition";

/**
 * A stretch of a medium whose words were left out of the result, for someone
 * to check: `repetition` when the engine kept writing the same word or
 * phrase there, decoded it again, and it still did.
 */
export interface ReviewRange {
    readonly start_ms: number;
    readonly end_ms: number;
    readonly reason: ReviewReason;
}

/** A segment of the result: one line of a subtitle, in one language. */
export interface TranscriptSegment {
    readonly start_ms: number;
    readonly end_ms: number;
    readonly text: string;
    /** Only when it is not the main language. */
    readonly language?: string;
}

/** How segments are formed. */
export interface Segmentation {
    readonly max_chars: number;
    readonly max_seconds: number;
}

/** A window of work: regions of speech transcribed together. */
export interface PlannedWindow {
    readonly index: number;
    readonly start_ms: number;
    readonly end_ms: number;
    readonly regions: readonly SpeechRegion[];
}
