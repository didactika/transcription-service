import type { ProcessQueue } from "@prisma/client";
import { describe, expect, it } from "vitest";
import TranscriptParts from "../../src/modules/assembly/transcript-parts";
import { EngineError } from "../../src/modules/engine/engine.error";
import MediaAddress from "../../src/modules/requests/media-address";
import { TranscribeMediaOrderSchema, TranscriptionBodySchema } from "../../src/modules/requests/request.schemas";
import EngineOutcomes from "../../src/modules/transcription/engine-outcomes";

const job = { id: 7, attempts: 0, details: { requestUuid: "5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11" } } as unknown as ProcessQueue;

describe("the address of a medium", () => {
    it("takes HTTPS addresses of the allowed hosts", () => {
        expect(MediaAddress.check("https://media.example.org/a.mp4", ["media.example.org"], false)).toEqual({ ok: true, host: "media.example.org" });
        expect(MediaAddress.check("https://cdn.example.org/a.mp4", [], false)).toEqual({ ok: true, host: "cdn.example.org" });
    });

    it.each([
        ["http://media.example.org/a.mp4", "Only HTTPS"],
        ["https://user:secret@media.example.org/a.mp4", "credentials"],
        ["https://media.example.net/a.mp4", "not in the list"],
        ["https://10.0.0.8/a.mp4", "private network"],
        ["https://[::1]/a.mp4", "private network"],
        ["https://localhost/a.mp4", "private network"],
        ["not an address", "not valid"],
    ])("refuses %s", (address, message) => {
        const check = MediaAddress.check(address, address.includes("example.net") ? ["media.example.org"] : [], false);

        expect(check.ok).toBe(false);
        expect(check.ok ? "" : check.failure.message).toContain(message);
        expect(check.ok ? "" : check.failure.reason_code).toBe("media_host_not_allowed");
    });

    it("lets HTTP and private addresses through only when private networks are allowed", () => {
        expect(MediaAddress.check("http://10.0.0.8/a.mp4", [], true)).toEqual({ ok: true, host: "10.0.0.8" });
    });
});

describe("the bodies", () => {
    it("fills the defaults of a request and of its options", () => {
        expect(TranscriptionBodySchema.parse({ media: { url: "https://media.example.org/a.mp4" } })).toEqual({
            request: { priority: "normal" },
            media: { url: "https://media.example.org/a.mp4" },
            options: { languages: [], word_timestamps: false, segmentation: {} },
        });
    });

    it("lower-cases language codes and refuses what is not one", () => {
        expect(TranscriptionBodySchema.parse({ media: { url: "https://media.example.org/a.mp4" }, options: { languages: ["ES", "pt-BR"] } }).options.languages).toEqual(["es", "pt-br"]);
        expect(TranscriptionBodySchema.safeParse({ media: { url: "https://media.example.org/a.mp4" }, options: { languages: ["spanish!"] } }).success).toBe(false);
    });

    it("needs request.uuid and the envelope in an order", () => {
        const body = { uuid: "834247f9-d5d8-483b-91c1-190e8b100840", fired_at: "2026-12-11T09:00:01.000Z", media: { url: "https://media.example.org/a.mp4" } };

        expect(TranscribeMediaOrderSchema.safeParse({ ...body, request: {} }).success).toBe(false);
        expect(TranscribeMediaOrderSchema.safeParse({ ...body, request: { uuid: "5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11" } }).success).toBe(true);
    });
});

describe("the errors of the engine", () => {
    it("waits without an attempt when the engine is full", () => {
        expect(EngineOutcomes.judge(job, new EngineError("busy", "engine_full", "Every slot is busy", true, 2000))).toEqual({ action: "wait", outcome: { id: 7, result: "notYet", reason: "engine_full", retryAfterMs: 2000 } });
    });

    it("tries again when the engine failed or the medium cannot be reached for now", () => {
        const failed = EngineOutcomes.judge(job, new EngineError("unavailable", "engine_error", "The engine failed", true));
        const unreachable = EngineOutcomes.judge(job, new EngineError("rejected", "media_unreachable", "The address does not answer", true));
        const network = EngineOutcomes.judge(job, new Error("connect ECONNREFUSED"));

        expect(failed).toMatchObject({ action: "retry", outcome: { result: "retry", newDetails: { failureCode: "engine_unavailable" } } });
        expect(unreachable).toMatchObject({ action: "retry", outcome: { newDetails: { failureCode: "media_unreachable" } } });
        expect(network).toMatchObject({ action: "retry", outcome: { newDetails: { failureCode: "engine_unavailable" } } });
    });

    it("fails the request when the medium is not acceptable", () => {
        expect(EngineOutcomes.judge(job, new EngineError("rejected", "media_access_denied", "No access", true))).toEqual({ action: "fail", code: "media_access_denied", message: "No access", retryable: true });
        expect(EngineOutcomes.judge(job, new EngineError("rejected", "media_too_long", "Too long", false))).toMatchObject({ action: "fail", code: "media_too_long", retryable: false });
    });
});

describe("the parts of a result", () => {
    const description = { language: "es", languages: [], duration_seconds: 10 };
    const envelope = { request: { uuid: "5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11" }, metrics: { duration_ms: 1, model: "primary" } };
    const segments = Array.from({ length: 50 }, (_, index) => ({ start_ms: index * 1000, end_ms: index * 1000 + 900, text: `Segmento número ${index} del ejemplo.` }));

    it("puts the whole result in one part when it fits", () => {
        const parts = TranscriptParts.split(description, segments, envelope, 1024 * 1024);

        expect(parts).toHaveLength(1);
        expect(parts[0]).toMatchObject({ part: { index: 0, count: 1 }, segment_count: 50, ...TranscriptParts.fingerprint(segments) });
    });

    it("cuts in order into parts under the limit, each with the fingerprint of the whole", () => {
        const parts = TranscriptParts.split(description, segments, envelope, 1200);
        const event = (part: unknown) => Buffer.byteLength(JSON.stringify({ uuid: "834247f9-d5d8-483b-91c1-190e8b100840", fired_at: "2026-12-11T09:00:01.000Z", ...envelope, transcript: part }));

        expect(parts.length).toBeGreaterThan(3);
        expect(parts.flatMap((part) => part.segments)).toEqual(segments);
        expect(parts.every((part) => event(part) <= 1200)).toBe(true);
        expect(parts.map((part) => part.part)).toEqual(parts.map((_, index) => ({ index, count: parts.length })));
    });

    it("refuses a limit no segment fits in", () => {
        expect(() => TranscriptParts.split(description, segments, envelope, 400)).toThrow("does not fit");
    });

    it("gives the fingerprint of an empty list", () => {
        expect(TranscriptParts.fingerprint([])).toEqual({ sha256: "4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945", bytes: 2 });
    });
});
