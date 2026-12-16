import { describe, expect, it } from "vitest";
import DatabaseUrlUtils from "../../src/shared/utils/database-url.utils";

describe("the connection pool", () => {
    it("takes its size and its wait from the connection string, which pg alone ignores", () => {
        const config = DatabaseUrlUtils.poolConfig("postgresql://user:secret@db.example.org:5432/service?connection_limit=24&pool_timeout=5");

        expect(config).toMatchObject({ max: 24, connectionTimeoutMillis: 5000 });
    });

    it("opens ten connections and waits twenty seconds for one when the address says nothing", () => {
        expect(DatabaseUrlUtils.poolConfig("postgresql://user:secret@db.example.org:5432/service")).toMatchObject({ max: 10, connectionTimeoutMillis: 20_000 });
    });

    it("turns the JIT compiler off on every connection, except behind PgBouncer or when the address sets options of its own", () => {
        expect(DatabaseUrlUtils.poolConfig("postgresql://user:secret@db.example.org:5432/service").options).toBe("-c jit=off");
        expect(DatabaseUrlUtils.poolConfig("postgresql://user:secret@db.example.org:5432/service?pgbouncer=true").options).toBeUndefined();
        expect(DatabaseUrlUtils.poolConfig("postgresql://user:secret@db.example.org:5432/service?options=-c%20work_mem%3D8MB").options).toBeUndefined();
    });
});
