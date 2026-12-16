import type { z } from "zod";
import { ProblemError } from "../http/problem.error";

/**
 * Opaque page cursors: the position of the last item of a page, written as
 * base64url JSON. A client passes it back untouched.
 */
export default class CursorUtils {
    /**
     * Writes a cursor.
     *
     * @param position - The position to resume from.
     * @returns The cursor.
     */
    public static encode(position: Record<string, string>): string {
        return Buffer.from(JSON.stringify(position), "utf8").toString("base64url");
    }

    /**
     * Reads a cursor. A cursor is client input: its position is checked whole,
     * so that one altered by hand is refused instead of reaching the database.
     *
     * @param cursor - The cursor a client sent back.
     * @param schema - The shape the position must have.
     * @returns The position.
     * @throws ProblemError when the cursor was not written by this service.
     */
    public static decode<T>(cursor: string, schema: z.ZodType<T>): T {
        const position = schema.safeParse(CursorUtils.parse(cursor));

        if (position.success) return position.data;

        throw ProblemError.invalid("cursor is not valid.");
    }

    /**
     * The JSON a cursor holds.
     *
     * @param cursor - The cursor.
     * @returns Its value, or null when it is not base64url JSON.
     */
    private static parse(cursor: string): unknown {
        try {
            return JSON.parse(Buffer.from(cursor, "base64url").toString("utf8")) as unknown;
        } catch {
            return null;
        }
    }
}
