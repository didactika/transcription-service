import type { Segmentation, TimedWord, TranscriptSegment } from "../../types/transcription/transcription.types";

const SENTENCE_END = [".", "?", "!", "…", "。", "？", "！"];

const CLAUSE_END = [",", ";", ":"];

const MAX_GAP_MS = 1000;

const MIN_SEGMENT_MS = 1000;

const START_LEAD_MS = 400;

/**
 * Turns timed words into the segments of a subtitle: at most `max_chars` characters and
 * `max_seconds` long, cut at sentence ends, pauses and commas, and never mixing two
 * languages. Every segment starts a little before its first word, because the model marks
 * words slightly late, and never overlaps the next one.
 */
export default class SegmentBuilder {
    /**
     * Builds the segments.
     *
     * @param words - The words, in order.
     * @param segmentation - How segments are formed.
     * @param mainLanguage - The main language; segments in it carry no language.
     * @returns The segments, in order.
     */
    public static build(words: readonly TimedWord[], segmentation: Segmentation, mainLanguage: string | null): TranscriptSegment[] {
        const cues: TimedWord[][] = [];
        let current: TimedWord[] = [];
        const length = (items: readonly TimedWord[]): number => items.reduce((sum, word) => sum + word.text.length + 1, 0);

        const flush = (): void => {
            if (current.length > 0) cues.push(current);
            current = [];
        };

        for (const word of words) {
            const last = current[current.length - 1];

            if (last && last.language !== word.language) flush();

            if (current.length > 0) {
                const tooLong = length(current) + word.text.length > segmentation.max_chars;
                const tooSlow = word.end_ms - current[0]!.start_ms > segmentation.max_seconds * 1000;
                const pause = word.start_ms - current[current.length - 1]!.end_ms > MAX_GAP_MS;

                if (tooLong || tooSlow || pause) {
                    const cut = SegmentBuilder.clauseCut(current);

                    if (cut !== null) {
                        const rest = current.slice(cut + 1);

                        current = current.slice(0, cut + 1);
                        flush();
                        current = rest;
                    } else {
                        flush();
                    }
                }
            }

            current.push(word);

            if (SENTENCE_END.some((end) => word.text.endsWith(end)) && length(current) > segmentation.max_chars * 0.25) flush();
        }

        flush();

        return SegmentBuilder.time(cues, mainLanguage);
    }

    /**
     * The last comma, semicolon or colon in the latter two thirds of a run of words.
     *
     * @param words - The words.
     * @returns The index of the word to cut after, or null.
     */
    private static clauseCut(words: readonly TimedWord[]): number | null {
        for (let index = words.length - 2; index > Math.floor(words.length / 3); index--) {
            if (CLAUSE_END.some((end) => words[index]!.text.endsWith(end))) return index;
        }

        return null;
    }

    /**
     * Gives each segment its times: a little before its first word, never overlapping the
     * next, never shorter than a second when there is room.
     *
     * @param cues - The words of each segment.
     * @param mainLanguage - The main language.
     * @returns The segments.
     */
    private static time(cues: readonly TimedWord[][], mainLanguage: string | null): TranscriptSegment[] {
        const starts: number[] = [];
        let previousEnd = 0;

        for (const cue of cues) {
            starts.push(Math.max(cue[0]!.start_ms - START_LEAD_MS, previousEnd, 0));
            previousEnd = cue[cue.length - 1]!.end_ms;
        }

        return cues.map((cue, index) => {
            const start = starts[index]!;
            let end = Math.max(cue[cue.length - 1]!.end_ms, start + MIN_SEGMENT_MS);
            const next = starts[index + 1];

            if (next !== undefined) end = Math.min(end, next - 40);

            end = Math.max(end, start + 200);

            const language = cue[0]!.language;

            return { start_ms: start, end_ms: end, text: cue.map((word) => word.text).join(" "), ...(language !== mainLanguage ? { language } : {}) };
        });
    }
}
