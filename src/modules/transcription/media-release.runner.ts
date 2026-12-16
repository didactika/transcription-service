import { Injectable } from "@nestjs/common";
import type { ProcessQueue } from "@prisma/client";
import { EngineClient } from "../engine/engine.client";
import { EngineError } from "../engine/engine.error";
import type { MediaReleaseDetails } from "../../types/queue/process-details.types";
import type { ProcessOutcome, ProcessRunner } from "../../types/queue/process-queue.types";

/**
 * `MEDIA_RELEASE`: tells the engine it may delete the audio of a medium. The
 * engine deletes it anyway once its cache time passes, so a release that keeps
 * failing costs disk for a while, never data. While the engine is full, not
 * there or refuses the token, the job waits without spending attempts.
 */
@Injectable()
export class MediaReleaseRunner implements ProcessRunner {
    public constructor(private readonly engine: EngineClient) {}

    /**
     * Runs the job.
     *
     * @param process - The job.
     * @returns How it went.
     */
    public async run(process: ProcessQueue): Promise<ProcessOutcome> {
        const { mediaId } = process.details as unknown as MediaReleaseDetails;

        try {
            await this.engine.release(mediaId);

            return { id: process.id, result: "succeeded", reason: "released" };
        } catch (error) {
            if (error instanceof EngineError && (error.kind === "busy" || error.kind === "unauthorized" || error.transient)) return { id: process.id, result: "notYet", reason: error.code, ...(error.retryAfterMs !== undefined ? { retryAfterMs: error.retryAfterMs } : {}) };

            return { id: process.id, result: "retry", error: error instanceof Error ? error : new Error(String(error)) };
        }
    }
}
