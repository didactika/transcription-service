import type { PlannedWindow, SpeechRegion } from "../../types/transcription/transcription.types";

/**
 * Cuts the speech of a medium into windows of about `WINDOW_SECONDS`, always between two
 * regions, so that no word is split between windows and every window can be transcribed
 * on its own, in any order and on any machine. Regions whose language no model covers are
 * left out: they are reported, not transcribed.
 */
export default class WindowPlanner {
    /**
     * Plans the windows of a medium.
     *
     * @param regions - The regions of speech, in order.
     * @param windowSeconds - The target length of a window.
     * @param supported - The languages some model transcribes.
     * @returns The windows, in order, none empty.
     */
    public static plan(regions: readonly SpeechRegion[], windowSeconds: number, supported: ReadonlySet<string>): PlannedWindow[] {
        const limit = windowSeconds * 1000;
        const windows: PlannedWindow[] = [];
        let current: SpeechRegion[] = [];

        const close = (): void => {
            if (current.length === 0) return;

            windows.push({ index: windows.length, start_ms: current[0]!.start_ms, end_ms: current[current.length - 1]!.end_ms, regions: current });
            current = [];
        };

        for (const region of regions) {
            if (!region.language || !supported.has(region.language)) continue;
            if (current.length > 0 && region.end_ms - current[0]!.start_ms > limit) close();

            current.push(region);
        }

        close();

        return windows;
    }
}
