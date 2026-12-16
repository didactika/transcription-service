import type { TranscriptLanguageBody } from "../events/event.types";
import type { PlannedWindow, PreparedMedium } from "../transcription/transcription.types";
import type { HistoryReason } from "./request-progress.types";

/** One step of the history of a request. */
export interface HistoryEntry {
    readonly status: string;
    readonly at: string;
    readonly reason?: HistoryReason;
}

/** What the ledger needs of a request to close its work. */
export interface RequestWork {
    readonly uuid: string;
    readonly reference: string | null;
    readonly mediaId: string | null;
    readonly windowsTotal: number;
}

/** What the preparation of a medium found, as the request keeps it. */
export interface RequestPlan {
    /** The medium as the engine prepared it. */
    readonly medium: PreparedMedium;
    /** The windows its speech was cut into. */
    readonly windows: readonly PlannedWindow[];
    /** Its languages, the main one first. */
    readonly languages: readonly TranscriptLanguageBody[];
    /** The main language, or null without speech. */
    readonly main: string | null;
}
