import { Injectable } from "@nestjs/common";
import { ProcessType } from "@prisma/client";
import { activeClient, runTransaction } from "../../database/transaction-context";
import { EventOutbox } from "../events/event-outbox";
import { RequestLedger } from "./request-ledger";
import type { FailureInput } from "../../types/requests/failure.types";
import type { OrderIntakeDetails } from "../../types/queue/process-details.types";

/**
 * What an order that could not be applied, after every attempt, leaves
 * behind: its request fails with `transcription_failed`, since whoever sent
 * the order waits for an event, and an alert is raised.
 */
@Injectable()
export class OrderIntakeFailures {
    public constructor(
        private readonly ledger: RequestLedger,
        private readonly outbox: EventOutbox,
    ) {}

    /**
     * Fails the request of an order out of attempts and raises the alert, in
     * the transaction of the caller. A request still being worked on fails; an
     * order `transcribe_media` whose request was never created tells its
     * requester with the event alone.
     *
     * @param details - The order.
     * @param attempts - The attempts it spent.
     */
    public async settle(details: OrderIntakeDetails, attempts: number): Promise<void> {
        const request = (details.order as { request?: { uuid?: unknown; reference?: unknown } }).request;
        const uuid = typeof request?.uuid === "string" ? request.uuid : null;
        const failure: FailureInput = { reason_code: "retries_exhausted", message: "The order could not be applied after several attempts.", retryable: true, attempts };

        await runTransaction(async () => {
            const failed = uuid !== null && details.name !== "cancel_transcription" && await this.ledger.fail(uuid, failure);

            if (uuid && !failed && details.name === "transcribe_media" && !await activeClient().request.findUnique({ where: { uuid }, select: { uuid: true } })) {
                await this.outbox.record([{
                    name: "transcription_failed",
                    body: { request: { uuid, ...(typeof request?.reference === "string" ? { reference: request.reference } : {}) }, failure: { ...failure, side: "service" } },
                }]);
            }

            await this.outbox.record([{
                name: "notification_generated",
                body: {
                    notification: {
                        kind: "transcription_job_failed",
                        severity: "error",
                        details_version: 1,
                        details: { job_type: ProcessType.ORDER_INTAKE, order: details.name, ...(uuid ? { request_uuid: uuid } : {}), reason_code: "retries_exhausted", attempts },
                    },
                },
            }]);
        });
    }
}
