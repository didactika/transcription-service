import type { Request } from "@prisma/client";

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
     * The priority of the jobs of a request.
     *
     * @param request - The request: where it came from and its priority.
     * @returns The priority, lower first.
     */
    public static of(request: Pick<Request, "source" | "priority">): number {
        const table = request.source === "api" ? BY_API : BY_ORDER;

        return table[request.priority] ?? table.normal!;
    }
}
