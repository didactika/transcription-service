import type { OrderIntakeDetails } from "../queue/process-details.types";

/** An order waiting to be written with the next batch, and how to tell its message how it went. */
export interface PendingIntake {
    readonly details: OrderIntakeDetails;
    readonly resolve: () => void;
    readonly reject: (error: unknown) => void;
}

/** An order of a batch, as the worker applies it: its job, the attempts the job spent and the order. */
export interface IntakeJob {
    readonly id: number;
    readonly attempts: number;
    readonly details: OrderIntakeDetails;
}
