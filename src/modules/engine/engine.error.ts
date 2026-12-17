import type { EngineErrorKind } from "../../types/engine/engine-error.types";
import type { AllowedOptions } from "../../types/engine/engine.types";

/** An answer of the engine that is not a success. */
export class EngineError extends Error {
    /**
     * @param kind - What the job should do about it.
     * @param code - The stable code of the engine (`media_unreachable`, `engine_full`…).
     * @param detail - What happened, without internal data.
     * @param retryable - Whether asking again, later or with a new address, may work.
     * @param retryAfterMs - How long the engine asked to wait, when it is busy.
     * @param transient - The engine is not there (nothing answers, or it answers 502, 503 or 504): the job waits without spending an attempt.
     * @param allowed - For `option_unsupported`, what may be sent instead.
     */
    public constructor(
        public readonly kind: EngineErrorKind,
        public readonly code: string,
        detail: string,
        public readonly retryable: boolean,
        public readonly retryAfterMs?: number,
        public readonly transient = false,
        public readonly allowed?: AllowedOptions,
    ) {
        super(detail);
        this.name = "EngineError";
    }
}
