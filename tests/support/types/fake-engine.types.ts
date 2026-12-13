/** A region of speech of a fake medium: language, start and end in milliseconds. */
export type FakeRegion = readonly [language: string | null, startMs: number, endMs: number];

/** What the fake engine answers for an address: a medium, or an error. */
export type FakeScenario =
    | { readonly kind: "medium"; readonly durationMs: number; readonly regions: readonly FakeRegion[] }
    | { readonly kind: "error"; readonly status: number; readonly code: string; readonly message: string; readonly retryable: boolean };

/** One call the fake engine received. */
export interface FakeCall {
    readonly method: string;
    readonly path: string;
    readonly body: Record<string, unknown> | null;
}
