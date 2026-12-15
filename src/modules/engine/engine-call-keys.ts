import { ProcessType, type ProcessQueue } from "@prisma/client";
import type { MediaReleaseDetails, RequestJobDetails, TranscriptionWindowDetails } from "../../types/queue/process-details.types";

/**
 * The key of each call to the engine in `operations.engine_call`: one row per
 * call the service means to make, whatever how many times it is tried, so a
 * retry updates its row instead of adding one.
 */
export default class EngineCallKeys {
    /**
     * The preparation of the medium of a request, also when it is prepared again.
     *
     * @param requestUuid - The request.
     * @returns The key.
     */
    public static prepare(requestUuid: string): string {
        return `prepare:${requestUuid}`;
    }

    /**
     * The transcription of one window of a request.
     *
     * @param requestUuid - The request.
     * @param index - The window.
     * @returns The key.
     */
    public static transcribe(requestUuid: string, index: number): string {
        return `transcribe:${requestUuid}:${index}`;
    }

    /**
     * The release of a medium from the cache of the engine.
     *
     * @param mediaId - The medium.
     * @returns The key.
     */
    public static release(mediaId: string): string {
        return `release:${mediaId}`;
    }

    /**
     * The keys of every call of a request, to close them when it ends.
     *
     * @param requestUuid - The request.
     * @returns A filter on `call_key`.
     */
    public static ofRequest(requestUuid: string): { OR: ({ callKey: string } | { callKey: { startsWith: string } })[] } {
        return { OR: [{ callKey: EngineCallKeys.prepare(requestUuid) }, { callKey: { startsWith: `transcribe:${requestUuid}:` } }] };
    }

    /**
     * The key of the call a job makes.
     *
     * @param process - The job.
     * @returns The key, or null when the job calls nothing of the engine.
     */
    public static ofJob(process: ProcessQueue): string | null {
        switch (process.type) {
            case ProcessType.TRANSCRIPTION_PLAN:
                return EngineCallKeys.prepare((process.details as unknown as RequestJobDetails).requestUuid);
            case ProcessType.TRANSCRIPTION_WINDOW: {
                const details = process.details as unknown as TranscriptionWindowDetails;

                return EngineCallKeys.transcribe(details.requestUuid, details.index);
            }
            case ProcessType.MEDIA_RELEASE:
                return EngineCallKeys.release((process.details as unknown as MediaReleaseDetails).mediaId);
            default:
                return null;
        }
    }
}
