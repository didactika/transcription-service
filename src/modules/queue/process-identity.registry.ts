import { Injectable } from "@nestjs/common";
import { ProcessType } from "@prisma/client";
import type { ProcessDetailsByType } from "../../types/queue/process-details.types";
import type {
    ProcessIdentity,
    ProcessIdentityReader,
    ProcessIdentityReaders,
    ProcessIdentityResolver,
} from "../../types/queue/process-identity.types";

/**
 * What makes two jobs the same job, per type: a second job with the same
 * identity is not queued while the first one is unfinished.
 */
@Injectable()
export class ProcessIdentityRegistry implements ProcessIdentityResolver {
    private static readonly READERS: ProcessIdentityReaders = {
        [ProcessType.ORDER_INTAKE]: ({ orderUuid }) => [orderUuid],
        [ProcessType.TRANSCRIPTION_PLAN]: ({ requestUuid }) => [requestUuid],
        [ProcessType.TRANSCRIPTION_WINDOW]: ({ requestUuid, index }) => [requestUuid, String(index)],
        [ProcessType.TRANSCRIPTION_ASSEMBLY]: ({ requestUuid }) => [requestUuid],
        [ProcessType.MEDIA_RELEASE]: ({ mediaId }) => [mediaId],
        [ProcessType.RETENTION_CLEANUP]: ({ target }) => [target],
    };

    /**
     * The identity of a job.
     *
     * @param type - The type of the job.
     * @param details - Its details.
     * @returns The identity.
     */
    public identityOf<T extends ProcessType>(type: T, details: ProcessDetailsByType[T]): ProcessIdentity {
        const reader = ProcessIdentityRegistry.READERS[type] as ProcessIdentityReader<T>;

        return reader(details);
    }
}
