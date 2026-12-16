import type { Prisma, PrismaClient } from "@prisma/client";

/** The Prisma client, or the client of the transaction in progress. */
export type DatabaseClient = PrismaClient | Prisma.TransactionClient;

/** How the work of a savepoint went: what it gave, or the error that undid it. */
export type SavepointResult<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: Error };
