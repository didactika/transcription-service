import { describe, expect, it } from "vitest";
import SegmentBuilder from "../../src/modules/assembly/segment-builder";
import SubtitleFormats from "../../src/modules/assembly/subtitle-formats";
import WindowPlanner from "../../src/modules/planning/window-planner";
import type { SpeechRegion, TimedWord } from "../../src/types/transcription/transcription.types";

const region = (start: number, end: number, language: string | null = "es"): SpeechRegion => ({ start_ms: start * 1000, end_ms: end * 1000, language, confidence: 0.9 });

const word = (start: number, end: number, text: string, language = "es"): TimedWord => ({ start_ms: start, end_ms: end, text, language });

describe("windows", () => {
    it("cuts between regions into windows of about the target length", () => {
        const regions = Array.from({ length: 30 }, (_, index) => region(index * 60, index * 60 + 50));
        const windows = WindowPlanner.plan(regions, 600, new Set(["es"]));

        expect(windows.map((window) => window.regions.length)).toEqual([10, 10, 10]);
        expect(windows.every((window) => window.end_ms - window.start_ms <= 600_000)).toBe(true);
        expect(windows.map((window) => window.index)).toEqual([0, 1, 2]);
    });

    it("leaves out regions whose language no model covers, and regions without language", () => {
        const windows = WindowPlanner.plan([region(0, 10, "es"), region(11, 20, "eu"), region(21, 30, null), region(31, 40, "en")], 600, new Set(["es", "en"]));

        expect(windows).toHaveLength(1);
        expect(windows[0]!.regions.map((one) => one.language)).toEqual(["es", "en"]);
    });

    it("plans nothing for a medium without speech", () => {
        expect(WindowPlanner.plan([], 600, new Set(["es"]))).toEqual([]);
    });
});

describe("segments", () => {
    const segmentation = { max_chars: 40, max_seconds: 6 };

    it("cuts at sentence ends and keeps segments within the limits", () => {
        const words = ["Hola", "a", "todos.", "Hoy", "empezamos", "el", "curso", "de", "física", "moderna."].map((text, index) => word(index * 400, index * 400 + 350, text));
        const segments = SegmentBuilder.build(words, segmentation, "es");

        expect(segments.map((segment) => segment.text)).toEqual(["Hola a todos.", "Hoy empezamos el curso de física", "moderna."]);
        expect(segments.every((segment) => segment.text.length <= 40)).toBe(true);
        expect(segments.every((segment) => segment.language === undefined)).toBe(true);
    });

    it("never mixes two languages in a segment and marks the ones not in the main language", () => {
        const words = [word(0, 300, "Como"), word(400, 700, "dice"), word(800, 1100, "the", "en"), word(1200, 1500, "book", "en"), word(1600, 1900, "aquí")];
        const segments = SegmentBuilder.build(words, segmentation, "es");

        expect(segments.map((segment) => [segment.text, segment.language ?? "main"])).toEqual([["Como dice", "main"], ["the book", "en"], ["aquí", "main"]]);
    });

    it("starts a segment after a pause and never overlaps the next one", () => {
        const segments = SegmentBuilder.build([word(1000, 1500, "uno"), word(5000, 5500, "dos")], segmentation, "es");

        expect(segments).toHaveLength(2);
        expect(segments[0]!.end_ms).toBeLessThan(segments[1]!.start_ms);
        expect(segments[0]!.start_ms).toBe(600);
    });
});

describe("formats", () => {
    const segments = [{ start_ms: 0, end_ms: 1500, text: "Hola <a> todos" }, { start_ms: 3_725_042, end_ms: 3_726_000, text: "the end", language: "en" }];

    it("writes WebVTT with escaped text and language spans", () => {
        expect(SubtitleFormats.vtt(segments)).toBe("WEBVTT\n\n00:00:00.000 --> 00:00:01.500\nHola &lt;a&gt; todos\n\n01:02:05.042 --> 01:02:06.000\n<lang en>the end</lang>\n");
    });

    it("writes SubRip and plain text", () => {
        expect(SubtitleFormats.srt(segments)).toBe("1\n00:00:00,000 --> 00:00:01,500\nHola <a> todos\n\n2\n01:02:05,042 --> 01:02:06,000\nthe end\n");
        expect(SubtitleFormats.text(segments)).toBe("Hola <a> todos\nthe end");
    });
});
