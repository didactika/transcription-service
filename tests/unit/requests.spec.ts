import type { ConfigService } from "@nestjs/config";
import type { ProcessQueue } from "@prisma/client";
import { describe, expect, it } from "vitest";
import TranscriptParts from "../../src/modules/assembly/transcript-parts";
import { EngineError } from "../../src/modules/engine/engine.error";
import MediaAddress from "../../src/modules/requests/media-address";
import { ProvideMediaOrderSchema, TranscribeMediaOrderSchema, TranscriptionBodySchema } from "../../src/modules/requests/request.schemas";
import FailureSides from "../../src/modules/requests/failure-sides";
import EngineCallOptions from "../../src/modules/engine/engine-call-options";
import RequestViews from "../../src/modules/requests/request.views";
import type { EngineAlerts } from "../../src/modules/transcription/engine-alerts";
import { EngineOutcomes } from "../../src/modules/transcription/engine-outcomes";
import type { FailureCode } from "../../src/types/requests/failure.types";

const job = { id: 7, attempts: 0, details: { requestUuid: "5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11" } } as unknown as ProcessQueue;

describe("the address of a medium", () => {
    it("takes HTTPS addresses of the allowed hosts", () => {
        expect(MediaAddress.check("https://media.example.org/a.mp4", ["media.example.org"], false)).toEqual({ ok: true, host: "media.example.org" });
        expect(MediaAddress.check("https://cdn.example.org/a.mp4", [], false)).toEqual({ ok: true, host: "cdn.example.org" });
    });

    it.each([
        ["http://media.example.org/a.mp4", "Only HTTPS", []],
        ["https://user:secret@media.example.org/a.mp4", "credentials", []],
        ["https://media.example.net/a.mp4", "not in the list", ["media.example.org"]],
        ["https://10.0.0.8/a.mp4", "private network", []],
        ["https://[::1]/a.mp4", "private network", []],
        ["https://localhost/a.mp4", "private network", []],
        ["not an address", "not valid", []],
    ])("refuses %s", (address: string, message: string, allowed: string[]) => {
        const check = MediaAddress.check(address, allowed, false);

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
            options: { languages: [], word_timestamps: false, segmentation: {}, transcript_mode: "verbatim" },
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

    it("takes an order with fields this version does not know, at any level, and drops them", () => {
        const envelope = { uuid: "834247f9-d5d8-483b-91c1-190e8b100840", fired_at: "2026-12-11T09:00:01.000Z", trace: "t-100001" };
        const order = TranscribeMediaOrderSchema.parse({
            ...envelope,
            request: { uuid: "5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11", tenant: "example" },
            media: { url: "https://media.example.org/a.mp4", size_bytes: 100_001 },
            options: { languages: ["es"], diarization: true, segmentation: { max_chars: 84, max_lines: 2 } },
        });
        const provide = ProvideMediaOrderSchema.parse({ ...envelope, request: { uuid: "5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11", tenant: "example" }, media: { url: "https://media.example.org/a.mp4", expires_at: "2026-12-11T10:00:00.000Z" } });

        expect(order).toEqual({
            uuid: envelope.uuid,
            fired_at: envelope.fired_at,
            request: { uuid: "5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11", priority: "normal" },
            media: { url: "https://media.example.org/a.mp4" },
            options: { languages: ["es"], word_timestamps: false, segmentation: { max_chars: 84 } },
        });
        expect(provide).toEqual({ uuid: envelope.uuid, fired_at: envelope.fired_at, request: { uuid: "5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11" }, media: { url: "https://media.example.org/a.mp4" } });
        expect(TranscriptionBodySchema.safeParse({ media: { url: "https://media.example.org/a.mp4", size_bytes: 100_001 } }).success).toBe(false);
    });

    it.each([
        ["a NUL character", "item\u0000-0042"],
        ["half a surrogate pair", "item-\ud800-0042"],
        ["an orphan low surrogate", "item-\udc00-0042"],
    ])("refuses text the database cannot store, with %s, in a body and in an order", (_case, reference) => {
        const order = { uuid: "834247f9-d5d8-483b-91c1-190e8b100840", fired_at: "2026-12-11T09:00:01.000Z", request: { uuid: "5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11", reference }, media: {} };

        expect(TranscriptionBodySchema.safeParse({ request: { reference }, media: { url: "https://media.example.org/a.mp4" } }).success).toBe(false);
        expect(TranscribeMediaOrderSchema.safeParse(order).success).toBe(false);
        expect(TranscriptionBodySchema.safeParse({ request: { reference: "item-😀-0042" }, media: { url: "https://media.example.org/a.mp4" } }).success).toBe(true);
    });
});

describe("the errors of the engine", () => {
    const alerts: string[] = [];
    const outcomes = (graceMs = 300_000): EngineOutcomes => new EngineOutcomes(
        { getOrThrow: () => graceMs } as unknown as ConfigService,
        { raise: async (kind: string) => await Promise.resolve(alerts.push(kind) > 0) } as unknown as EngineAlerts,
    );

    it("waits without an attempt when the engine is full", async () => {
        expect(await outcomes().judge(job, new EngineError("busy", "engine_full", "Every slot is busy", true, 2000))).toEqual({ action: "wait", waitingFor: "engine_busy", outcome: { id: 7, result: "notYet", reason: "engine_full", retryAfterMs: 2000, newDetails: { ...(job.details as object), failureCode: "engine_unavailable" } } });
    });

    it("tries again when the engine failed or the medium cannot be reached for now", async () => {
        const failed = await outcomes().judge(job, new EngineError("unavailable", "engine_error", "The engine failed", true));
        const unreachable = await outcomes().judge(job, new EngineError("rejected", "media_unreachable", "The address does not answer", true));
        const network = await outcomes().judge(job, new Error("connect ECONNREFUSED"));

        expect(failed).toMatchObject({ action: "retry", outcome: { result: "retry", newDetails: { failureCode: "engine_unavailable" } } });
        expect(unreachable).toMatchObject({ action: "retry", outcome: { newDetails: { failureCode: "media_unreachable" } } });
        expect(network).toMatchObject({ action: "retry", outcome: { newDetails: { failureCode: "engine_unavailable" } } });
    });

    it("ends the request when the medium is not acceptable", async () => {
        expect(await outcomes().judge(job, new EngineError("rejected", "media_access_denied", "No access", true))).toEqual({ action: "fail", failure: { reason_code: "media_access_denied", message: "No access", retryable: true, attempts: 1 } });
        expect(await outcomes().judge(job, new EngineError("rejected", "media_too_long", "Too long", false))).toMatchObject({ action: "fail", failure: { reason_code: "media_too_long", retryable: false } });
    });

    it("ends the request at once, with engine_rejected, when the engine refuses the call as not valid", async () => {
        expect(await outcomes().judge(job, new EngineError("rejected", "invalid_request", "regions must be a non-empty list", false))).toMatchObject({ action: "fail", failure: { reason_code: "engine_rejected", retryable: false } });
    });

    it("waits for an operator, and raises an alert, when the engine refuses the token", async () => {
        alerts.length = 0;

        expect(await outcomes().judge(job, new EngineError("unauthorized", "engine_unauthorized", "A valid engine token is required", true, 60_000))).toMatchObject({ action: "wait", waitingFor: "operator", outcome: { result: "notYet", retryAfterMs: 60_000 } });
        expect(alerts).toEqual(["engine_unauthorized"]);
    });

    it("waits while the engine is not there, keeping when this job first found it away, and alerts past the grace", async () => {
        alerts.length = 0;

        const outage = new EngineError("unavailable", "engine_unavailable", "connect ECONNREFUSED", true, 5000, true);
        const first = await outcomes().judge(job, outage);
        const since = ((first as unknown as { outcome: { newDetails: { engineDownSince: string } } }).outcome.newDetails).engineDownSince;
        const later = await outcomes().judge({ ...job, details: { ...(job.details as object), engineDownSince: new Date(Date.now() - 600_000).toISOString() } } as unknown as ProcessQueue, outage);

        expect(first).toMatchObject({ action: "wait", waitingFor: "engine_outage", outcome: { result: "notYet", retryAfterMs: 5000 } });
        expect(Date.now() - Date.parse(since)).toBeLessThan(5000);
        expect(alerts).toEqual(["engine_unavailable"]);
        expect(later).toMatchObject({ action: "wait", waitingFor: "engine_outage" });
    });
});

describe("the options of a transcript", () => {
    const url = "https://media.example.org/a.mp4";
    const order = { uuid: "834247f9-d5d8-483b-91c1-190e8b100840", fired_at: "2026-12-11T09:00:01.000Z", request: { uuid: "5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11" }, media: { url } };

    it("takes a style and a longest region through the API, verbatim and the setting of the engine by default", () => {
        expect(TranscriptionBodySchema.parse({ media: { url }, options: {} }).options).toEqual({ languages: [], word_timestamps: false, segmentation: {}, transcript_mode: "verbatim" });
        expect(TranscriptionBodySchema.parse({ media: { url }, options: { transcript_mode: "clean", region_max_seconds: 20.5 } }).options).toMatchObject({ transcript_mode: "clean", region_max_seconds: 20.5 });

        for (const options of [{ transcript_mode: "tidy" }, { transcript_mode: null }, { region_max_seconds: 0 }, { region_max_seconds: -5 }, { region_max_seconds: 601 }, { region_max_seconds: "20" }]) {
            expect(TranscriptionBodySchema.safeParse({ media: { url }, options }).success).toBe(false);
        }
    });

    it("takes a style in an order but not a longest region, and leaves an order without them as it was", () => {
        expect(TranscribeMediaOrderSchema.parse({ ...order, options: { transcript_mode: "clean", region_max_seconds: 20 } }).options).toEqual({ languages: [], word_timestamps: false, segmentation: {}, transcript_mode: "clean", region_max_seconds: 20 });
        expect(TranscribeMediaOrderSchema.parse({ ...order, options: { languages: ["es"] } }).options).toEqual({ languages: ["es"], word_timestamps: false, segmentation: {} });
        expect(TranscribeMediaOrderSchema.parse(order).options).toEqual({ languages: [], word_timestamps: false, segmentation: {} });
        expect(TranscribeMediaOrderSchema.safeParse({ ...order, options: { transcript_mode: "tidy" } }).success).toBe(false);
    });

    it("sends the engine only the options a request set, and checks only those that are not the defaults", () => {
        const base = { languages: [], word_timestamps: false, segmentation: {} };

        expect(EngineCallOptions.of(base)).toEqual({});
        expect(EngineCallOptions.of({ ...base, transcript_mode: "clean", region_max_seconds: 12 })).toEqual({ transcript_mode: "clean", region_max_seconds: 12 });
        expect([EngineCallOptions.areDefault(base), EngineCallOptions.areDefault({ ...base, transcript_mode: "verbatim" })]).toEqual([true, true]);
        expect([EngineCallOptions.areDefault({ ...base, transcript_mode: "clean" }), EngineCallOptions.areDefault({ ...base, region_max_seconds: 28 })]).toEqual([false, false]);
    });

    it("shows a request stored without a style as verbatim", () => {
        expect(RequestViews.options({ languages: [], word_timestamps: false, segmentation: {} })).toEqual({ languages: [], word_timestamps: false, segmentation: {}, transcript_mode: "verbatim" });
        expect(RequestViews.options({ languages: [], word_timestamps: false, segmentation: {}, transcript_mode: "clean", region_max_seconds: 20 })).toMatchObject({ transcript_mode: "clean", region_max_seconds: 20 });
    });

    it("ends a request whose options a model cannot do as rejected, without what may be sent instead", async () => {
        const outcomes = new EngineOutcomes({ getOrThrow: () => 300_000 } as unknown as ConfigService, { raise: async () => undefined } as unknown as EngineAlerts);
        const allowed = { transcript_mode: ["verbatim" as const], region_max_seconds: { min: 1, max: 30 } };
        const verdict = await outcomes.judge(job, new EngineError("rejected", "option_unsupported", "The model cannot write a clean transcript; it writes verbatim", false, undefined, false, allowed));

        expect(verdict).toEqual({ action: "fail", failure: { reason_code: "option_unsupported", message: "The model cannot write a clean transcript; it writes verbatim", retryable: false, attempts: 1 } });
    });
});

describe("the side of a failure", () => {
    it("rejects for what only the requester can change, and fails for what the service could not do", () => {
        expect(["media_unreachable", "media_access_denied", "media_host_not_allowed", "media_unsupported", "media_too_long", "language_unsupported", "option_unsupported"].map((code) => FailureSides.statusOf(code as FailureCode))).toEqual(Array(7).fill("REJECTED"));
        expect(["engine_unavailable", "engine_rejected", "event_too_large", "retries_exhausted"].map((code) => FailureSides.statusOf(code as FailureCode))).toEqual(Array(4).fill("FAILED"));
    });
});

describe("the parts of a result", () => {
    const description = { language: "es", languages: [], duration_seconds: 10, review: [] };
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
