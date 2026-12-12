import type { TranscriptPartBody } from "../events/event.types";

/** The description of a result that every part repeats. */
export type TranscriptDescription = Omit<TranscriptPartBody, "part" | "segments" | "segment_count" | "sha256" | "bytes">;

/** The fingerprint of a list of segments. */
export interface SegmentsFingerprint {
    /** SHA-256, in hexadecimal, of the canonical JSON of the segments in UTF-8. */
    readonly sha256: string;
    /** Size of the canonical JSON of the segments in UTF-8. */
    readonly bytes: number;
}

/** What an event carries around the result, which also counts towards the limit. */
export interface PartEnvelope {
    readonly request: object;
    readonly metrics: object;
}
