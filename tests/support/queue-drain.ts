import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import { ProcessStatus, ProcessType } from "@prisma/client";
import { PrismaService } from "../../src/database/prisma.service";
import { ProcessQueueService } from "../../src/modules/queue/process-queue.service";
import { AssemblyRunner } from "../../src/modules/transcription/assembly.runner";
import { MediaReleaseRunner } from "../../src/modules/transcription/media-release.runner";
import { PlanRunner } from "../../src/modules/transcription/plan.runner";
import { WindowRunner } from "../../src/modules/transcription/window.runner";
import { RetentionRunner } from "../../src/modules/worker/runners/retention.runner";
import type { ProcessOutcome, ProcessRunner } from "../../src/types/queue/process-queue.types";

/** An outcome with the type of the job it belongs to. */
export interface DrainedOutcome extends ProcessOutcome {
    readonly type: ProcessType;
}

/**
 * Runs queued jobs one by one, in the order they were queued, until none is
 * left that can run now: a job that waits (`notYet`) or must be tried again
 * (`retry`) stays queued and is not run again in the same drain.
 *
 * @param app - The application.
 * @param types - Only jobs of these types; every type when left out.
 * @returns The outcome of every job run.
 */
export async function drainQueue(app: NestFastifyApplication, types?: readonly ProcessType[]): Promise<DrainedOutcome[]> {
    const prisma = app.get(PrismaService);
    const runners: Record<ProcessType, ProcessRunner> = {
        [ProcessType.TRANSCRIPTION_PLAN]: app.get(PlanRunner),
        [ProcessType.TRANSCRIPTION_WINDOW]: app.get(WindowRunner),
        [ProcessType.TRANSCRIPTION_ASSEMBLY]: app.get(AssemblyRunner),
        [ProcessType.MEDIA_RELEASE]: app.get(MediaReleaseRunner),
        [ProcessType.RETENTION_CLEANUP]: app.get(RetentionRunner),
    };
    const outcomes: DrainedOutcome[] = [];
    const waiting = new Set<number>();

    for (;;) {
        const job = await prisma.processQueue.findFirst({
            where: { status: ProcessStatus.PENDING, ...(types ? { type: { in: [...types] } } : {}), id: { notIn: [...waiting] } },
            orderBy: { id: "asc" },
        });

        if (!job) return outcomes;

        const outcome = await runners[job.type].run(job);

        outcomes.push({ ...outcome, type: job.type });

        if (outcome.result === "notYet" || outcome.result === "retry") {
            waiting.add(job.id);

            if (outcome.result === "retry") {
                await prisma.processQueue.update({ where: { id: job.id }, data: { attempts: { increment: 1 }, ...(outcome.newDetails ? { details: outcome.newDetails as object } : {}) } });
            }

            continue;
        }

        const status = outcome.result === "succeeded" ? ProcessStatus.COMPLETED : outcome.result === "skipped" ? ProcessStatus.SKIPPED : ProcessStatus.FAILED;

        await app.get(ProcessQueueService).saveResults([{ id: job.id, status, attempts: job.attempts + 1 }]);
    }
}
