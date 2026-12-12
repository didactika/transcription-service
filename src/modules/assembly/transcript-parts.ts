import { createHash } from "node:crypto";
import type { SegmentBody, TranscriptPartBody } from "../../types/events/event.types";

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

/** The envelope fields the outbox adds, with the longest values they can take. */
const ENVELOPE_PLACEHOLDER = { uuid: "00000000-0000-0000-0000-000000000000", fired_at: "2026-01-01T00:00:00.000Z" };

/**
 * Cuts a result into ordered parts that each fit in one event of at most
 * `EVENT_MAX_BYTES`, so that whoever consumes the events never needs the API.
 * Every part carries the whole description, the fingerprint of the whole list
 * of segments and `part: {index, count}`; joined in order, the parts give the
 * list back exactly.
 */
export default class TranscriptParts {
    /**
     * A segment with its keys in the canonical order: `start_ms`, `end_ms`,
     * `text` and, when there is one, `language`.
     *
     * @param segment - The segment, its keys in any order.
     * @returns The same segment, its keys in the canonical order.
     */
    public static canonical(segment: SegmentBody): SegmentBody {
        return { start_ms: segment.start_ms, end_ms: segment.end_ms, text: segment.text, ...(segment.language === undefined ? {} : { language: segment.language }) };
    }

    /**
     * The fingerprint of a list of segments, over their canonical JSON: an array
     * of objects with the keys in the order `start_ms`, `end_ms`, `text`,
     * `language`, and no spaces. Whoever receives the segments, in any key
     * order, writes them the same way to check the fingerprint.
     *
     * @param segments - The segments, in order.
     * @returns Its SHA-256 and its size.
     */
    public static fingerprint(segments: readonly SegmentBody[]): SegmentsFingerprint {
        const json = JSON.stringify(segments.map((segment) => TranscriptParts.canonical(segment)));

        return { sha256: createHash("sha256").update(json).digest("hex"), bytes: Buffer.byteLength(json) };
    }

    /**
     * Cuts the segments into parts.
     *
     * @param description - What every part repeats.
     * @param segments - Every segment, in order.
     * @param envelope - What the event carries besides the result.
     * @param limit - The largest event, in bytes.
     * @returns One result per event, in order.
     * @throws Error when not even one segment fits in an event.
     */
    public static split(description: TranscriptDescription, segments: readonly SegmentBody[], envelope: PartEnvelope, limit: number): TranscriptPartBody[] {
        const fingerprint = TranscriptParts.fingerprint(segments);
        const shell: TranscriptPartBody = {
            ...description,
            segment_count: segments.length,
            sha256: fingerprint.sha256,
            bytes: fingerprint.bytes,
            part: { index: 999_999, count: 999_999 },
            segments: [],
        };
        const overhead = Buffer.byteLength(JSON.stringify({ ...ENVELOPE_PLACEHOLDER, ...envelope, transcript: shell }));
        const budget = limit - overhead;
        const chunks: SegmentBody[][] = [];
        let current: SegmentBody[] = [];
        let used = 0;

        for (const segment of segments) {
            const size = Buffer.byteLength(JSON.stringify(segment)) + (current.length > 0 ? 1 : 0);

            if (current.length > 0 && used + size > budget) {
                chunks.push(current);
                current = [];
                used = 0;
            }

            const own = Buffer.byteLength(JSON.stringify(segment));

            if (own > budget) throw new Error(`A segment of ${own} bytes does not fit in an event of ${limit} bytes`);

            used += current.length > 0 ? own + 1 : own;
            current.push(segment);
        }

        chunks.push(current);

        return chunks.map((chunk, index) => ({ ...shell, part: { index, count: chunks.length }, segments: chunk }));
    }
}
