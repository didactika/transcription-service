import { randomUUID } from "node:crypto";
import http from "node:http";
import type { ReviewRange } from "../../src/types/transcription/transcription.types";
import type { FakeCall, FakeRegion, FakeScenario } from "./types/fake-engine.types";

/** The port the tests reach the fake engine on; `ENGINE_URL` points at it. */
export const FAKE_ENGINE_PORT = 57090;

/** The token the tests share with the fake engine; `ENGINE_TOKEN` holds it. */
export const FAKE_ENGINE_TOKEN = "test-engine-token-0123456789abcdef-0123";

/**
 * A stand-in for the speech engine with the same `engine/v1` interface: it
 * answers each address with the medium or the error a test set for it, writes
 * three words per region, and can be told to be full for a number of calls or
 * to forget every medium, as after a restart. Its model writes the styles in
 * `modes` and takes regions of up to `clipSeconds`; options past them are
 * refused with `option_unsupported`, as the engine does. In `clean` mode it
 * leaves out the second word of every region, as a clean transcript leaves
 * out a repetition.
 */
export class FakeEngine {
    /** What each address answers, by the path of the address. */
    public readonly scenarios = new Map<string, FakeScenario>();

    /** Every call received, in order. */
    public readonly calls: FakeCall[] = [];

    /** Languages with a model. */
    public supported: ReadonlySet<string> = new Set(["es", "en", "fr", "pt", "it"]);

    /** How many slots the engine says it has. */
    public slots = 2;

    /** The transcript styles its model writes. */
    public modes: readonly string[] = ["verbatim", "clean"];

    /** The longest region its model takes. */
    public clipSeconds = 35;

    /** How many of the next calls answer 429. */
    public busy = 0;

    /** How many of the next calls answer 500. */
    public broken = 0;

    /** How many answers to give as an engine that is not there: 503 to every call. */
    public down = 0;

    /** How many answers to give as an engine that refuses the token: 401 to every call. */
    public refused = 0;

    /** Stretches of the medium the engine left out for review, as after a repetition loop; each window answers those inside its regions. */
    public review: readonly ReviewRange[] = [];

    /** Whether to answer windows as an engine older than `review`, without the field. */
    public withoutReview = false;

    /** Runs before a POST is answered, while its caller waits: to change the world in the middle of a call. */
    public hold: ((call: FakeCall) => Promise<void>) | null = null;

    private readonly media = new Map<string, FakeRegion[]>();

    private server: http.Server | null = null;

    /**
     * A medium with these regions of speech.
     *
     * @param regions - The regions.
     * @param durationMs - The length of the medium.
     * @returns The scenario.
     */
    public static medium(regions: readonly FakeRegion[], durationMs?: number): FakeScenario {
        return { kind: "medium", durationMs: durationMs ?? (regions.at(-1)?.[2] ?? 0) + 2000, regions };
    }

    /**
     * Starts listening.
     */
    public async start(): Promise<void> {
        this.server = http.createServer((request, response) => {
            const chunks: Buffer[] = [];

            request.on("data", (chunk: Buffer) => chunks.push(chunk));
            request.on("end", () => {
                const text = Buffer.concat(chunks).toString("utf8");
                const body = text ? JSON.parse(text) as Record<string, unknown> : null;

                const call = { method: request.method ?? "", path: request.url ?? "", body };

                this.calls.push(call);

                const hold = request.method === "POST" ? this.hold : null;

                void (hold ? hold(call) : Promise.resolve()).then(() => this.answer(request, body, response));
            });
        });

        await new Promise<void>((resolve) => this.server!.listen(FAKE_ENGINE_PORT, "127.0.0.1", resolve));
    }

    /**
     * Stops listening.
     */
    public async stop(): Promise<void> {
        await new Promise<void>((resolve) => (this.server ? this.server.close(() => resolve()) : resolve()));
        this.server = null;
    }

    /**
     * Forgets every call, scenario and medium.
     */
    public reset(): void {
        this.calls.length = 0;
        this.scenarios.clear();
        this.media.clear();
        this.busy = 0;
        this.broken = 0;
        this.down = 0;
        this.refused = 0;
        this.hold = null;
        this.review = [];
        this.withoutReview = false;
        this.slots = 2;
        this.supported = new Set(["es", "en", "fr", "pt", "it"]);
        this.modes = ["verbatim", "clean"];
        this.clipSeconds = 35;
    }

    /**
     * Forgets every medium, as an engine that restarted.
     */
    public forgetMedia(): void {
        this.media.clear();
    }

    /**
     * How many media the engine still keeps.
     *
     * @returns The number.
     */
    public mediaKept(): number {
        return this.media.size;
    }

    private answer(request: http.IncomingMessage, body: Record<string, unknown> | null, response: http.ServerResponse): void {
        const send = (status: number, payload: unknown, headers: Record<string, string> = {}): void => {
            const data = payload === null ? "" : JSON.stringify(payload);

            response.writeHead(status, { "content-type": "application/json", "content-length": Buffer.byteLength(data), ...headers });
            response.end(data);
        };

        if (this.down > 0) {
            this.down -= 1;

            return send(503, { code: "engine_starting", message: "The engine is starting", retryable: true });
        }

        if (this.refused > 0) {
            this.refused -= 1;

            return send(401, { code: "unauthorized", message: "A valid engine token is required" });
        }

        if (request.headers.authorization !== `Bearer ${FAKE_ENGINE_TOKEN}`) return send(401, { code: "unauthorized", message: "A valid engine token is required" });
        if (this.busy > 0 && request.method === "POST") {
            this.busy -= 1;

            return send(429, { code: "engine_full", message: "Every slot is busy", retryable: true }, { "retry-after": "1" });
        }

        if (this.broken > 0) {
            this.broken -= 1;

            return send(500, { code: "engine_error", message: "The engine failed", retryable: true });
        }

        const route = request.url ?? "";

        if (request.method === "GET" && route === "/engine/v1/capacity") {
            return send(200, {
                device: "cpu", cores: 8, slots: this.slots, slots_free: this.slots, prepare_slots: 1, downloads: 3, threads_per_slot: 4, batch_size: 8, memory_budget_bytes: 8 * 1024 ** 3, media_prepared: this.media.size,
                model: "primary", language_model: "primary", language_routes: {},
                models: [{ name: "primary", languages: [...this.supported].sort() }],
            });
        }

        if (request.method === "POST" && route === "/engine/v1/options") {
            const refused = this.refuse(body ?? {});

            return refused ? send(422, refused) : send(204, null);
        }

        if (request.method === "POST" && route === "/engine/v1/media") {
            const refused = this.refuse(body ?? {});

            return refused ? send(422, refused) : this.prepare(body ?? {}, send);
        }

        const match = /^\/engine\/v1\/media\/([0-9a-f-]{36})(\/windows)?$/.exec(route);

        if (match && request.method === "DELETE" && !match[2]) {
            this.media.delete(match[1]!);

            return send(204, null);
        }

        if (match && request.method === "POST" && match[2]) return this.transcribe(match[1]!, body ?? {}, send);

        return send(404, { code: "not_found", message: "No such route" });
    }

    /**
     * The refusal of options the model cannot do, as the engine answers it.
     *
     * @param body - The body of the call.
     * @returns The answer, or null when the model can do them.
     */
    private refuse(body: Record<string, unknown>): Record<string, unknown> | null {
        const mode = (body.transcript_mode as string | undefined) ?? "verbatim";
        const seconds = body.region_max_seconds as number | undefined;
        const allowed = { transcript_mode: [...this.modes], region_max_seconds: { min: 1, max: this.clipSeconds } };

        if (!this.modes.includes(mode)) return { code: "option_unsupported", message: `The model cannot write a ${mode} transcript; it writes ${this.modes.join(", ")}`, retryable: false, allowed };
        if (seconds !== undefined && (seconds < 1 || seconds > this.clipSeconds)) return { code: "option_unsupported", message: `region_max_seconds must be between 1 and ${this.clipSeconds} for the model`, retryable: false, allowed };

        return null;
    }

    private prepare(body: Record<string, unknown>, send: (status: number, payload: unknown) => void): void {
        const scenario = this.scenarios.get(new URL(String(body.url)).pathname);

        if (!scenario) return send(422, { code: "media_unreachable", message: "Nothing is at the address", retryable: false });
        if (scenario.kind === "error") return send(scenario.status, { code: scenario.code, message: scenario.message, retryable: scenario.retryable });

        const languages = (body.languages as string[] | undefined) ?? [];
        const regions = scenario.regions.map(([language, start, end]): FakeRegion => [languages.length === 1 ? languages[0]! : language, start, end]);
        const mediaId = randomUUID();
        const totals = new Map<string, number>();

        for (const [language, start, end] of regions) if (language) totals.set(language, (totals.get(language) ?? 0) + end - start);

        const speech = [...totals.values()].reduce((sum, one) => sum + one, 0);

        this.media.set(mediaId, regions);
        send(200, {
            media_id: mediaId,
            duration_ms: scenario.durationMs,
            speech_ms: regions.reduce((sum, [, start, end]) => sum + end - start, 0),
            regions: regions.map(([language, start, end]) => ({ start_ms: start, end_ms: end, language, confidence: language ? 0.9 : 0 })),
            languages: [...totals.entries()].sort((one, other) => other[1] - one[1]).map(([language, ms]) => ({
                language, speech_ms: ms, share: Math.round((ms / speech) * 1000) / 1000, confidence: 0.9, supported: this.supported.has(language),
            })),
        });
    }

    private transcribe(mediaId: string, body: Record<string, unknown>, send: (status: number, payload: unknown) => void): void {
        if (!this.media.has(mediaId)) return send(404, { code: "media_not_found", message: "The medium is not prepared, or was released", retryable: true });

        const regions = (body.regions ?? []) as { start_ms: number; end_ms: number; language: string }[];
        const unsupported = regions.find((region) => !this.supported.has(region.language));

        if (unsupported) return send(422, { code: "language_unsupported", message: `No model transcribes ${unsupported.language}`, retryable: false });

        const refused = this.refuse({ transcript_mode: body.transcript_mode });

        if (refused) return send(422, refused);

        const words = regions.flatMap((region, index) => {
            const step = Math.floor((region.end_ms - region.start_ms) / 3);

            return [0, 1, 2].map((position) => ({
                start_ms: region.start_ms + position * step,
                end_ms: region.start_ms + (position + 1) * step,
                text: `${region.language}${region.start_ms / 1000}w${position}${position === 2 ? "." : ""}`,
                language: region.language,
                index,
            })).map(({ index: _index, ...word }) => word).filter((_word, position) => body.transcript_mode !== "clean" || position !== 1);
        });

        const models = Object.fromEntries([...new Set(regions.map((region) => region.language))].map((language) => [language, "primary"]));
        const review = this.review.filter((range) => regions.some((region) => range.start_ms >= region.start_ms && range.end_ms <= region.end_ms));

        send(200, this.withoutReview ? { words, models } : { words, models, review });
    }
}
