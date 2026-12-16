import { describe, expect, it } from "vitest";
import QueuePriority from "../../src/modules/requests/queue-priority";

describe("the place of a request in the queue", () => {
    it("puts every request asked for through the API before every order of the bus, and orders each group by priority", () => {
        const order = [
            { source: "order", priority: "high" },
            { source: "api", priority: "low" },
            { source: "order", priority: "low" },
            { source: "api", priority: "high" },
            { source: "order", priority: "normal" },
            { source: "api", priority: "normal" },
        ] as const;
        const sorted = [...order].sort((one, other) => QueuePriority.of(one) - QueuePriority.of(other));

        expect(sorted).toEqual([
            { source: "api", priority: "high" },
            { source: "api", priority: "normal" },
            { source: "api", priority: "low" },
            { source: "order", priority: "high" },
            { source: "order", priority: "normal" },
            { source: "order", priority: "low" },
        ]);
    });

    it("gives the plan of a request let into the pipeline one place ahead of those of its priority still waiting for their turn", () => {
        expect(QueuePriority.plan({ source: "order", priority: "normal", status: "QUEUED" })).toBe(100);
        expect(QueuePriority.plan({ source: "order", priority: "normal", status: "PREPARING" })).toBe(99);
        expect(QueuePriority.plan({ source: "api", priority: "high", status: "QUEUED" })).toBe(5);
    });
});
