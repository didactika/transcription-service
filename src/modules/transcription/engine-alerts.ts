import { Injectable, Logger } from "@nestjs/common";
import { runTransaction } from "../../database/transaction-context";
import { EventOutbox } from "../events/event-outbox";
import type { EngineAlertKind } from "../../types/transcription/engine-outcomes.types";

/** How often one process raises the same alert at most. */
const EVERY_MS = 10 * 60 * 1000;

/**
 * Raises `notification_generated` for a problem of the engine an operator
 * has to fix (a token it refuses, an engine that stays away), at most once
 * every ten minutes per kind and process, so that thousands of jobs waiting
 * for the same thing raise one alert, not thousands.
 */
@Injectable()
export class EngineAlerts {
    private readonly logger = new Logger(EngineAlerts.name);

    private readonly raisedAt = new Map<EngineAlertKind, number>();

    public constructor(private readonly outbox: EventOutbox) {}

    /**
     * Raises an alert unless this process raised the same one a short while ago.
     *
     * @param kind - What is wrong.
     * @param details - What the alert tells about it.
     * @returns Whether the alert was raised now.
     */
    public async raise(kind: EngineAlertKind, details: Record<string, unknown>): Promise<boolean> {
        const last = this.raisedAt.get(kind) ?? 0;

        if (Date.now() - last < EVERY_MS) return false;

        this.raisedAt.set(kind, Date.now());
        this.logger.error(`${kind}: ${JSON.stringify(details)}`);

        try {
            await runTransaction(async () => {
                await this.outbox.record([{ name: "notification_generated", body: { notification: { kind, severity: "error", details_version: 1, details } } }]);
            });
        } catch (error) {
            this.logger.warn(`Could not raise the alert ${kind}: ${error instanceof Error ? error.message : String(error)}`);
        }

        return true;
    }
}
