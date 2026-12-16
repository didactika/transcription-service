import { RequestStatus, type Request } from "@prisma/client";

/** The place in the queue of each priority, for a request that arrived by the bus. */
const BY_ORDER: Readonly<Record<string, number>> = { high: 50, normal: 100, low: 150 };

/** The place in the queue of each priority, for a request that arrived through the API: always before the bus. */
const BY_API: Readonly<Record<string, number>> = { high: 5, normal: 10, low: 15 };

/**
 * The priority of the jobs of a request in the queue (lower runs first). A
 * request asked for through the API goes before every request that arrived as
 * an order on the bus, whatever their priorities; within each, `high` goes
 * before `normal` and `normal` before `low`. Work already running is not
 * stopped: the next free slot goes to the request that comes first.
 */
export default class QueuePriority {
    /**
     * The priority of the windows and the assembly of a request.
     *
     * @param request - The request: where it came from and its priority.
     * @returns The priority, lower first.
     */
    public static of(request: Pick<Request, "source" | "priority">): number {
        const table = request.source === "api" ? BY_API : BY_ORDER;

        return table[request.priority] ?? table.normal!;
    }

    /**
     * The priority of the plan of a request. A request already let into the
     * pipeline (its medium was given, its turn had come) goes ahead of those of
     * its priority still waiting for their turn.
     *
     * @param request - The request: where it came from, its priority and its status.
     * @returns The priority, lower first.
     */
    public static plan(request: Pick<Request, "source" | "priority" | "status">): number {
        return QueuePriority.of(request) - (request.status === RequestStatus.QUEUED ? 0 : 1);
    }
}
