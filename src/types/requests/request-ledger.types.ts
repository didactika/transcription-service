/** One step of the history of a request. */
export interface HistoryEntry {
    readonly status: string;
    readonly at: string;
    readonly reason?: string;
}
