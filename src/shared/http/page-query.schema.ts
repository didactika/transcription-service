import { z } from "zod";

/**
 * A whole number written in decimal digits, read from a query string. Anything
 * else (`0x10`, `1e2`, ` 7`) is left as it came and refused by the number schema.
 *
 * @param schema - The number it must then be.
 * @returns The schema.
 */
const digits = (schema: z.ZodNumber): z.ZodType<number> => z.preprocess((value) => (typeof value === "string" && /^\d{1,16}$/.test(value) ? Number(value) : value), schema);

/** Query of a page of a list: by number (`page`, from 1) or by `cursor`, the `nextCursor` of the previous page. */
export const PageQuerySchema = z.object({
    page: digits(z.number().int().min(1)).optional(),
    limit: digits(z.number().int().min(1).max(200)).default(50),
    cursor: z.string().max(512).optional(),
}).strict();
