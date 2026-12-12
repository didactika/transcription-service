import type { FailureBody } from "../events/event.types";

/** What the check of a media address found. */
export type MediaAddressCheck =
    | { readonly ok: true; readonly host: string }
    | { readonly ok: false; readonly host: string; readonly failure: FailureBody };
