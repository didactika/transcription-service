import type { TranscriptMode } from "../requests/requests.types";
import type { ReviewRange, TimedWord } from "../transcription/transcription.types";

/**
 * The options of a request that a call to the engine carries. Each one is
 * sent only when the request set it, so that a request without them is sent
 * as before: `verbatim` and the `REGION_MAX_SECONDS` of the engine.
 */
export interface EngineOptions {
    /** The style of the transcript; `verbatim` when left out. */
    readonly transcript_mode?: TranscriptMode;
    /** The longest region of speech the engine cuts; its `REGION_MAX_SECONDS` when left out. */
    readonly region_max_seconds?: number;
}

/** What may be sent instead of options a model of the engine cannot do, as the engine and `422 option_unsupported` tell it. */
export interface AllowedOptions {
    /** The transcript styles every model of the request writes. */
    readonly transcript_mode: TranscriptMode[];
    /** The bounds of `region_max_seconds`: the shortest region, and the longest clip every model of the request takes. */
    readonly region_max_seconds: { readonly min: number; readonly max: number };
}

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
    /** Stretches whose words were left out because the model looped on them; absent on an older engine. */
    readonly review?: ReviewRange[];
}

/** The threads the engine runs, part by part, against the cores of its container. */
export interface EngineThreadBudget {
    /** Threads of the slots: slots times threads per slot. */
    readonly slots: number;
    /** Threads of the analysis lanes: lanes times threads per lane. */
    readonly analysis: number;
    /** Threads of the downloads: one ffmpeg of one thread each. */
    readonly downloads: number;
    /** Their sum, which the engine keeps within its cores. */
    readonly total: number;
    /** The cores of the container of the engine. */
    readonly cores: number;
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
    /** Threads of each analysis lane, which identifies the languages of a medium; absent on an older engine. */
    readonly analysis_threads?: number;
    /** The threads of every part of the engine, their total and the cores they share; absent on an older engine. */
    readonly thread_budget?: EngineThreadBudget;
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
