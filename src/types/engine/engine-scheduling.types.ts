/** How the work is shared over the slots of the engine now. */
export interface SchedulingLimits {
    /** The slots of the engine, as it last said. */
    readonly slots: number;
    /** The most windows of one request that run at once; null for a fair share of the slots between the requests. */
    readonly windowsPerRequest: number | null;
    /** How many requests are kept being asked for, prepared or prepared ahead of the slots. */
    readonly preparedReserve: number;
    /** How many requests may be in the pipeline at once. */
    readonly pipelineRequests: number;
}

/** The scheduling as `GET /v1/operations/engine` shows it: the limits and the requests at each step now. */
export interface SchedulingView {
    readonly slots: number;
    readonly windows_per_request: number | null;
    readonly prepared_reserve: number;
    readonly pipeline_requests: number;
    readonly now: {
        readonly queued: number;
        readonly awaiting_media: number;
        readonly preparing: number;
        readonly prepared: number;
        readonly transcribing: number;
        readonly windows_running: number;
    };
}
