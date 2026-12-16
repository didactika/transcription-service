import type { FailureInput } from "./failure.types";

/** What the check of a media address found. */
export type MediaAddressCheck =
    | { readonly ok: true; readonly host: string }
    | { readonly ok: false; readonly host: string; readonly failure: FailureInput };
