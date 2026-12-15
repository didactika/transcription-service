import { describe, expect, it } from "vitest";
import { EngineGate } from "../../src/modules/engine/engine-gate";

describe("the engine gate", () => {
    const pending = (): { promise: Promise<void>; resolve: () => void } => {
        let resolve!: () => void;
        const promise = new Promise<void>((done) => {
            resolve = done;
        });

        return { promise, resolve };
    };

    it("lets through as many calls as slots and makes the rest wait in order", async () => {
        const gate = new EngineGate(2);
        const started: number[] = [];
        const calls = [pending(), pending(), pending()];
        const running = calls.map(async (call, index) => await gate.run(async () => {
            started.push(index);
            await call.promise;
        }));

        await Promise.resolve();
        expect(started).toEqual([0, 1]);
        expect(gate.busy).toBe(2);
        expect(gate.queued).toBe(1);

        calls[0]!.resolve();
        await new Promise((done) => setTimeout(done, 0));
        expect(started).toEqual([0, 1, 2]);

        calls[1]!.resolve();
        calls[2]!.resolve();
        await Promise.all(running);
        expect(gate.busy).toBe(0);
    });

    it("lets waiting calls through when it grows, and never goes below one slot", async () => {
        const gate = new EngineGate(0);
        const blocker = pending();
        const first = gate.run(async () => await blocker.promise);
        let second = false;
        const next = gate.run(async () => {
            second = true;
        });

        await Promise.resolve();
        expect(gate.limit).toBe(1);
        expect(second).toBe(false);

        gate.resize(2);
        await next;
        expect(second).toBe(true);

        blocker.resolve();
        await first;
    });

    it("frees the slot when the call fails", async () => {
        const gate = new EngineGate(1);

        await expect(gate.run(async () => await Promise.reject(new Error("engine_full")))).rejects.toThrow("engine_full");
        expect(gate.busy).toBe(0);
        await expect(gate.run(async () => await Promise.resolve(1))).resolves.toBe(1);
    });
});
