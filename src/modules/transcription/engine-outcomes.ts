import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { RequestWait, type ProcessQueue } from "@prisma/client";
import { EngineError } from "../engine/engine.error";
import FailureSides from "../requests/failure-sides";
import { EngineAlerts } from "./engine-alerts";
import type { EngineJobDetails, EngineVerdict } from "../../types/transcription/engine-outcomes.types";
import type { FailureCode } from "../../types/requests/failure.types";

/**
 * Decides what a job does about an error of the engine:
 *
 * - The engine is full: wait without spending an attempt.
 *
 * A job that waits for the engine past the ceiling of waits of the worker
 * fails its request with `engine_unavailable`.
 * - The engine is not there (nothing answers, 502, 503, 504): wait without
 *   spending an attempt, as long as it lasts. Each job keeps when it first
 *   found the engine away; past `ENGINE_UNAVAILABLE_GRACE_MS` an alert is
 *   raised, and the job keeps waiting.
 * - The engine refuses the token (401, 403): an error of the deployment, not of
 *   the request; an alert is raised and the job waits for an operator.
 * - The engine failed, did not answer in time, or the medium could not be
 *   reached for now: try again, spending an attempt.
 * - The medium or the call is not acceptable and trying again will not help
 *   (400, or 422 with `retryable: false`): end the request with the code of
 *   the engine, or `engine_rejected` when the code is not one of the failure
 *   codes.
 */
@Injectable()
export class EngineOutcomes {
    private readonly graceMs: number;

    public constructor(
        config: ConfigService,
        private readonly alerts: EngineAlerts,
    ) {
        this.graceMs = config.getOrThrow<number>("ENGINE_UNAVAILABLE_GRACE_MS");
    }

    /**
     * The verdict on an error.
     *
     * @param process - The job.
     * @param error - What went wrong.
     * @returns What to do.
     */
    public async judge(process: ProcessQueue, error: unknown): Promise<EngineVerdict> {
        const { engineDownSince, ...details } = process.details as unknown as EngineJobDetails;
        const retry = (code: FailureCode, reason?: string): EngineVerdict => ({
            action: "retry",
            outcome: { id: process.id, result: "retry", error: error instanceof Error ? error : new Error(String(error)), ...(reason ? { reason } : {}), newDetails: { ...details, failureCode: code } },
        });

        if (!(error instanceof EngineError)) return retry("engine_unavailable");

        const wait = (waitingFor: RequestWait, extra: Partial<EngineJobDetails> = {}): EngineVerdict => ({
            action: "wait",
            waitingFor,
            outcome: { id: process.id, result: "notYet", reason: error.code, ...(error.retryAfterMs !== undefined ? { retryAfterMs: error.retryAfterMs } : {}), newDetails: { ...details, failureCode: "engine_unavailable", ...extra } },
        });

        if (error.kind === "unauthorized") {
            await this.alerts.raise("engine_unauthorized", { message: error.message });

            return wait(RequestWait.operator);
        }

        if (error.transient) {
            const since = engineDownSince ?? new Date().toISOString();

            if (Date.now() - Date.parse(since) >= this.graceMs) await this.alerts.raise("engine_unavailable", { since, message: error.message });

            return wait(RequestWait.engine_outage, { engineDownSince: since });
        }

        if (error.kind === "busy") return wait(RequestWait.engine_busy);

        if (error.kind === "rejected") {
            if (error.retryable && (error.code === "media_unreachable" || !FailureSides.isCode(error.code))) {
                return retry(FailureSides.isCode(error.code) ? error.code : "engine_unavailable", error.code);
            }

            if (FailureSides.isCode(error.code)) return { action: "fail", failure: { reason_code: error.code, message: error.message, retryable: error.retryable, attempts: process.attempts + 1 } };

            return { action: "fail", failure: { reason_code: "engine_rejected", message: `The engine refused the call (${error.code}): ${error.message}`, retryable: false, attempts: process.attempts + 1 } };
        }

        return retry("engine_unavailable", error.code);
    }
}
