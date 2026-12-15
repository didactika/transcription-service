import type { OrderIntakeDetails } from "../queue/process-details.types";

/** An order waiting to be written with the next batch, and how to tell its message how it went. */
export interface PendingIntake {
    readonly details: OrderIntakeDetails;
    readonly resolve: () => void;
    readonly reject: (error: unknown) => void;
}
