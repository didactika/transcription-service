import path from "node:path";

const directory = process.env.TEST_DIRECTORY ?? "";

/**
 * The environment of the test process: the database of this run and the keys
 * file written by the tests.
 */
Object.assign(process.env, {
    SERVICE_ENVIRONMENT: "test",
    SERVICE_LOG_LEVEL: process.env.SERVICE_LOG_LEVEL ?? "NONE",
    DATABASE_URL: process.env.TEST_DATABASE_URL,
    PUBLIC_BASE_URL: "http://service.test",
    AUTH_KEYS_FILE: path.join(directory, "keys.json"),
    AUTH_KEYS_RELOAD_SECONDS: "1",
    RATE_LIMIT_PER_MINUTE: "100000",
    WORKER_POLL_MIN_MS: "50",
    WORKER_POLL_MAX_MS: "200",
    ENGINE_URL: "http://127.0.0.1:57090",
    ENGINE_TOKEN: "test-engine-token-0123456789abcdef-0123",
    ENGINE_BUSY_RETRY_MS: "100",
    MEDIA_ALLOWED_HOSTS: "media.example.org",
    WINDOW_SECONDS: "60",
});
