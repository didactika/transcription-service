import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { EngineCallStatus, type Prisma } from "@prisma/client";
import { readFileSync } from "node:fs";
import http from "node:http";
import https from "node:https";
import { PrismaService } from "../../database/prisma.service";
import EngineCallKeys from "./engine-call-keys";
import { EngineError } from "./engine.error";
import { EngineGate } from "./engine-gate";
import type { PreparedMedium } from "../../types/transcription/transcription.types";
import type { EngineCapacity, EngineRegion, RawAnswer, TranscribedWindow } from "../../types/engine/engine.types";

/** Answers that mean the engine is not there now (a restart, a rollout), not that a call failed. */
const OUTAGE_STATUSES: ReadonlySet<number> = new Set([502, 503, 504]);

/** Network failures that mean nothing answered at the address of the engine. */
const OUTAGE_CODES: ReadonlySet<string> = new Set(["ECONNREFUSED", "ECONNRESET", "EHOSTUNREACH", "ENETUNREACH", "ENOTFOUND", "EAI_AGAIN", "EPIPE"]);

/** How long a job waits before asking again while the engine does not answer. */
const OUTAGE_RETRY_MS = 5000;

/**
 * The client of the speech engine (`engine/v1`). Every call is written to
 * `operations.engine_call` with its duration and result, and every answer
 * that is not a success becomes an {@link EngineError} that says what the job
 * should do.
 *
 * The calls that take a slot of the engine, `prepare` and `transcribe`, go
 * through an {@link EngineGate} as wide as the slots the engine says it has,
 * read from `/engine/v1/capacity` every `ENGINE_CAPACITY_REFRESH_MS`: they
 * wait here for a free slot instead of being refused. An answer that the
 * engine is full (another replica took the slot) is not a failure: it is not
 * written to `engine_call`, and how many there were is logged once a minute.
 * Neither is an answer that the engine lost the audio of a medium
 * (`media_not_found`, after a restart): the job prepares it again.
 *
 * While nothing answers at the address of the engine, or it answers 502, 503
 * or 504, for less than `ENGINE_UNAVAILABLE_GRACE_MS` (five minutes), the
 * calls are not written either and the jobs wait without spending attempts;
 * the log tells when the engine stopped answering and when it came back.
 * Past that time every call is written and retried as before.
 *
 * Each call the service means to make has one row, named by its key
 * ({@link EngineCallKeys}): a failure leaves it `retrying` and counts the
 * attempt, a later success turns it `completed`; it turns `failed` only when
 * nothing will call it again (its request failed or was canceled, or its job
 * ran out of attempts). A retry never adds a row.
 *
 * It uses `node:http` rather than `fetch` because a window of ten minutes of
 * speech can take longer than the five minutes `fetch` waits for the headers.
 */
@Injectable()
export class EngineClient {
    private readonly logger = new Logger(EngineClient.name);

    private readonly base: URL;

    private readonly token: string;

    private readonly timeoutMs: number;

    private readonly busyRetryMs: number;

    private readonly capacityRefreshMs: number;

    private readonly gate = new EngineGate(1);

    /** Preparations at once, apart from the slots, when the engine prepares apart. */
    private readonly prepareGate = new EngineGate(1);

    private preparesApart = false;

    private capacityReadAt = 0;

    private capacityReading: Promise<void> | null = null;

    private readonly outageGraceMs: number;

    private outageSince: number | null = null;

    private busyAnswers = 0;

    private goneAnswers = 0;

    private busyReportedAt = Date.now();

    public constructor(
        config: ConfigService,
        private readonly prisma: PrismaService,
    ) {
        this.base = new URL(config.getOrThrow<string>("ENGINE_URL"));
        this.timeoutMs = config.getOrThrow<number>("ENGINE_TIMEOUT_MS");
        this.busyRetryMs = config.getOrThrow<number>("ENGINE_BUSY_RETRY_MS");
        this.capacityRefreshMs = config.getOrThrow<number>("ENGINE_CAPACITY_REFRESH_MS");
        this.outageGraceMs = config.getOrThrow<number>("ENGINE_UNAVAILABLE_GRACE_MS");

        const file = config.get<string>("ENGINE_TOKEN_FILE");

        this.token = (file ? readFileSync(file, "utf8") : config.get<string>("ENGINE_TOKEN") ?? "").trim();

        if (this.token.length < 32) throw new Error("ENGINE_TOKEN (or ENGINE_TOKEN_FILE) must hold at least 32 characters");
    }

    /**
     * Asks the engine to read a medium, find its speech and the language of each region.
     *
     * @param url - Where the medium is.
     * @param languages - Languages expected: one fixes it, several narrow the choice, none leaves it open.
     * @param requestUuid - The request the medium belongs to, which names the call.
     * @returns The medium as the engine prepared it.
     */
    public async prepare(url: string, languages: readonly string[], requestUuid: string): Promise<PreparedMedium> {
        const work = async (): Promise<PreparedMedium> => await this.call<PreparedMedium>("prepare", "POST", "/engine/v1/media", { url, languages }, EngineCallKeys.prepare(requestUuid));

        await this.refreshCapacity();

        return this.preparesApart ? await this.prepareGate.run(work) : await this.gate.run(work);
    }

    /**
     * Asks the engine to transcribe regions of a prepared medium.
     *
     * @param mediaId - The medium.
     * @param regions - The regions, each with its language.
     * @param callKey - The key of the call: {@link EngineCallKeys.transcribe}.
     * @returns The timed words and the model of each language.
     */
    public async transcribe(mediaId: string, regions: readonly EngineRegion[], callKey: string): Promise<TranscribedWindow> {
        return await this.inSlot(async () => await this.call<TranscribedWindow>("transcribe", "POST", `/engine/v1/media/${encodeURIComponent(mediaId)}/windows`, { regions }, callKey));
    }

    /**
     * Tells the engine it may delete the audio of a medium.
     *
     * @param mediaId - The medium.
     */
    public async release(mediaId: string): Promise<void> {
        await this.call<null>("release", "DELETE", `/engine/v1/media/${encodeURIComponent(mediaId)}`, undefined, EngineCallKeys.release(mediaId));
    }

    /**
     * Reads the capacity of the engine and its models.
     *
     * @returns The capacity.
     */
    public async capacity(): Promise<EngineCapacity> {
        const capacity = await this.call<EngineCapacity>("capacity", "GET", "/engine/v1/capacity", undefined, null);

        this.capacityReadAt = Date.now();

        if (capacity.slots > 0 && capacity.slots !== this.gate.limit) {
            this.logger.log(`The engine has ${capacity.slots} slots (${capacity.threads_per_slot} threads each); calls to it are sent ${capacity.slots} at a time`);
            this.gate.resize(capacity.slots);
        }

        this.preparesApart = (capacity.downloads ?? 0) > 0;

        if (capacity.downloads && capacity.downloads !== this.prepareGate.limit) {
            this.logger.log(`The engine prepares media apart from its slots: ${capacity.downloads} downloads, ${capacity.prepare_slots ?? 1} analysed at once`);
            this.prepareGate.resize(capacity.downloads);
        }

        return capacity;
    }

    /**
     * How many calls the engine takes at once, as it last said; reads it again
     * in the background when the last reading is older than
     * `ENGINE_CAPACITY_REFRESH_MS`. One until the engine has answered.
     *
     * @returns The slots of the engine.
     */
    public get slots(): number {
        void this.refreshCapacity();

        return this.gate.limit;
    }

    /**
     * How many media the engine prepares at once: its downloads when it prepares
     * apart from its slots, otherwise its slots.
     *
     * @returns The preparations at once.
     */
    public get prepareWidth(): number {
        void this.refreshCapacity();

        return this.preparesApart ? this.prepareGate.limit : this.gate.limit;
    }

    private async inSlot<T>(work: () => Promise<T>): Promise<T> {
        await this.refreshCapacity();

        return await this.gate.run(work);
    }

    private async refreshCapacity(): Promise<void> {
        if (Date.now() - this.capacityReadAt < this.capacityRefreshMs) return;

        this.capacityReading ??= this.capacity()
            .then(() => undefined)
            .catch((error: unknown) => {
                this.capacityReadAt = Date.now();
                this.logger.warn(`Could not read the capacity of the engine; calls are sent ${this.gate.limit} at a time: ${error instanceof Error ? error.message : String(error)}`);
            })
            .finally(() => {
                this.capacityReading = null;
            });

        await this.capacityReading;
    }

    private noteQuiet(kind: "busy" | "gone"): void {
        if (kind === "busy") this.busyAnswers += 1;
        else this.goneAnswers += 1;

        if (Date.now() - this.busyReportedAt < 60_000) return;

        if (this.busyAnswers > 0) this.logger.log(`The engine answered full ${this.busyAnswers} times in the last minute; the jobs wait for a slot without spending attempts`);
        if (this.goneAnswers > 0) this.logger.log(`The engine had lost the audio of ${this.goneAnswers} media in the last minute (it restarted or the audio expired); the jobs prepare it again`);
        this.busyAnswers = 0;
        this.goneAnswers = 0;
        this.busyReportedAt = Date.now();
    }

    /**
     * Whether a call that met an outage is still within its grace: the engine
     * stopped answering less than `ENGINE_UNAVAILABLE_GRACE_MS` ago.
     *
     * @param error - What the call met.
     * @returns Whether the job should only wait.
     */
    private withinGrace(error: EngineError): boolean {
        const now = Date.now();

        if (this.outageSince === null) {
            this.outageSince = now;
            this.logger.warn(`The engine does not answer (${error.message}); the jobs wait up to ${Math.round(this.outageGraceMs / 1000)} s without spending attempts`);
        }

        return now - this.outageSince < this.outageGraceMs;
    }

    private answered(): void {
        if (this.outageSince === null) return;

        this.logger.log(`The engine answers again after ${Math.round((Date.now() - this.outageSince) / 1000)} s`);
        this.outageSince = null;
    }

    private static isNetworkFailure(caught: unknown): boolean {
        const code = (caught as { code?: unknown } | null)?.code;

        return (typeof code === "string" && OUTAGE_CODES.has(code)) || (caught instanceof Error && caught.message === "socket hang up");
    }

    private async call<T>(operation: string, method: string, path: string, body: unknown, key: string | null): Promise<T> {
        const started = Date.now();
        let outage = false;

        try {
            const answer = await this.send(method, path, body);

            outage = OUTAGE_STATUSES.has(answer.status);

            if (!outage) this.answered();

            if (answer.status >= 200 && answer.status < 300) {
                if (key) await this.record(key, operation, path, EngineCallStatus.completed, started, { status: answer.status });

                return answer.body as T;
            }

            throw this.errorOf(answer);
        } catch (caught) {
            const error = caught instanceof EngineError
                ? caught
                : new EngineError("unavailable", "engine_unavailable", caught instanceof Error ? caught.message : String(caught), true);

            if ((outage || EngineClient.isNetworkFailure(caught)) && this.withinGrace(error)) {
                throw new EngineError("unavailable", "engine_unavailable", error.message, true, OUTAGE_RETRY_MS, true);
            }

            if (error.kind === "busy") {
                this.capacityReadAt = 0;
                this.noteQuiet("busy");
            } else if (error.kind === "gone") {
                this.noteQuiet("gone");
            } else if (key) {
                await this.record(key, operation, path, EngineCallStatus.retrying, started, { code: error.code, kind: error.kind, message: error.message.slice(0, 300) });
            }

            throw error;
        }
    }

    private errorOf(answer: RawAnswer): EngineError {
        const body = (answer.body ?? {}) as { code?: string; message?: string; retryable?: boolean };
        const code = body.code ?? `engine_${answer.status}`;
        const message = body.message ?? `The engine answered ${answer.status}`;

        if (answer.status === 429 || (answer.status === 409 && code === "model_not_resident")) {
            const seconds = Number(answer.retryAfter);

            return new EngineError("busy", code, message, true, Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : this.busyRetryMs);
        }

        if (answer.status === 404 && code === "media_not_found") return new EngineError("gone", code, message, true);
        if (answer.status >= 400 && answer.status < 500) return new EngineError("rejected", code, message, body.retryable === true);

        return new EngineError("unavailable", code, message, true);
    }

    private send(method: string, path: string, body?: unknown): Promise<RawAnswer> {
        const url = new URL(path, this.base);
        const payload = body === undefined ? undefined : Buffer.from(JSON.stringify(body));
        const transport = url.protocol === "https:" ? https : http;

        return new Promise<RawAnswer>((resolve, reject) => {
            const request = transport.request(url, {
                method,
                headers: {
                    authorization: `Bearer ${this.token}`,
                    accept: "application/json",
                    ...(payload ? { "content-type": "application/json", "content-length": String(payload.length) } : {}),
                },
                timeout: this.timeoutMs,
            }, (response) => {
                const chunks: Buffer[] = [];

                response.on("data", (chunk: Buffer) => chunks.push(chunk));
                response.on("end", () => {
                    const text = Buffer.concat(chunks).toString("utf8");
                    const parsed = EngineClient.parse(text);

                    const retryAfter = response.headers["retry-after"];

                    resolve({ status: response.statusCode ?? 0, body: parsed, retryAfter: Array.isArray(retryAfter) ? retryAfter[0] : retryAfter });
                });
                response.on("error", reject);
            });

            request.on("timeout", () => request.destroy(new Error(`The engine did not answer within ${this.timeoutMs} ms`)));
            request.on("error", reject);
            request.end(payload);
        });
    }

    private static parse(text: string): unknown {
        if (text.length === 0) return null;

        try {
            return JSON.parse(text) as unknown;
        } catch {
            return { message: text.slice(0, 200) };
        }
    }

    /**
     * Writes the outcome of an attempt on the row of its call, creating the
     * row at the first attempt and counting the others. Awaited, so that the
     * job that closes a call always finds its row.
     *
     * @param key - The key of the call.
     * @param operation - `prepare`, `transcribe` or `release`.
     * @param path - The path asked for.
     * @param status - `completed` or `retrying`.
     * @param started - When the attempt started.
     * @param result - What came back.
     */
    private async record(key: string, operation: string, path: string, status: EngineCallStatus, started: number, result: Prisma.InputJsonObject): Promise<void> {
        const details = { request: { path: path.replace(/[0-9a-f-]{36}/g, ":media") }, result, durationMs: Date.now() - started };

        try {
            await this.prisma.engineCall.upsert({
                where: { callKey: key },
                create: { callKey: key, operation, status, details },
                update: { status, details, attempts: { increment: 1 } },
            });
        } catch (error) {
            this.logger.warn(`Could not write the call to the engine: ${error instanceof Error ? error.message : String(error)}`);
        }
    }
}
