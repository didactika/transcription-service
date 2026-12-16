import { afterAll, describe, expect, it } from "vitest";
import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import RuntimeContext from "../../src/runtime/runtime-context";

describe("the HTTP runtime", () => {
    let app: NestFastifyApplication | null = null;

    afterAll(async () => {
        await app?.close();
    });

    it("reads its body limit through the validator of the environment, where a blank variable takes the default", async () => {
        process.env.BODY_LIMIT_BYTES = "";
        app = await RuntimeContext.createHttp("api");
        await app.init();
        await app.getHttpAdapter().getInstance().ready();

        const response = await app.inject({ method: "POST", url: "/v1/transcriptions", headers: { "content-type": "application/json" }, payload: JSON.stringify({ media: { url: "https://media.example.org/a.mp4" }, request: { reference: "x".repeat(2000) } }) });

        expect(response.statusCode).toBe(401);
    });
});
