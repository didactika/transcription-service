import type { TimedWord } from "../transcription/transcription.types";

/** A region sent to the engine to transcribe, with the language it is in. */
export interface EngineRegion {
    readonly start_ms: number;
    readonly end_ms: number;
    readonly language: string;
}

/** What the engine answers for a window. */
export interface TranscribedWindow {
    readonly words: TimedWord[];
    readonly models: Record<string, string>;
}

/** What the engine says of its capacity. */
export interface EngineCapacity {
    readonly device: string;
    readonly slots: number;
    readonly slots_free: number;
    readonly threads_per_slot: number;
    readonly batch_size: number;
    readonly memory_budget_bytes: number;
    readonly media_prepared: number;
    readonly models: { name: string; languages: string[] }[];
}

/** An answer of the engine before it is read: status, body and `Retry-After`. */
export interface RawAnswer {
    readonly status: number;
    readonly body: unknown;
    readonly retryAfter: string | undefined;
}
