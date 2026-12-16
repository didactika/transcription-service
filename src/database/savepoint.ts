import { activeClient } from "./transaction-context";
import type { SavepointResult } from "../types/database/transaction-context.types";

/**
 * Runs part of the transaction in progress inside a savepoint: when it throws,
 * only its own writes are undone and the transaction goes on, so that one
 * piece of work that fails does not undo the others.
 *
 * Raw SQL for correctness: Prisma has no savepoints, and an error inside a
 * PostgreSQL transaction aborts it until it is rolled back to one.
 *
 * @param name - The name of the savepoint: letters, digits and underscores.
 * @param work - What to run.
 * @returns What it gave, or the error it threw.
 */
export async function inSavepoint<T>(name: string, work: () => Promise<T>): Promise<SavepointResult<T>> {
    if (!/^[a-z_][a-z0-9_]*$/.test(name)) throw new Error(`Not a savepoint name: ${name}`);

    const client = activeClient();

    await client.$executeRawUnsafe(`SAVEPOINT ${name}`);

    try {
        const value = await work();

        await client.$executeRawUnsafe(`RELEASE SAVEPOINT ${name}`);

        return { ok: true, value };
    } catch (error) {
        await client.$executeRawUnsafe(`ROLLBACK TO SAVEPOINT ${name}`);

        return { ok: false, error: error instanceof Error ? error : new Error(String(error)) };
    }
}
