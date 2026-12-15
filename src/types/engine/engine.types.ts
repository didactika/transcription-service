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
    /** Media analysed at once, apart from the slots; absent on an engine that prepares inside its slots. */
    readonly prepare_slots?: number;
    /** Media downloaded at once, apart from the slots; absent on an engine that prepares inside its slots. */
    readonly downloads?: number;
    /** The main model, which transcribes every language not sent to another one. */
    readonly model?: string;
    /** The model that tells the language of each stretch of speech. */
    readonly language_model?: string;
    /** Languages sent to a model other than the main one. */
    readonly language_routes?: Record<string, string>;
    /** Every loaded model with the languages it transcribes here. */
    readonly models: { name: string; languages: string[] }[];
}

/** An answer of the engine before it is read: status, body and `Retry-After`. */
export interface RawAnswer {
    readonly status: number;
    readonly body: unknown;
    readonly retryAfter: string | undefined;
}
