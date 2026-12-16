import { Logger, type INestApplicationContext } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { FastifyAdapter, type NestFastifyApplication } from "@nestjs/platform-fastify";
import qs from "qs";
import EnvironmentValidator from "../config/environment.validator";
import LoggingConfig from "../config/logging.config";
import SecurityHeaders from "../shared/http/security-headers";
import type { RuntimeName } from "../types/config/runtime.types";

/**
 * How every entry point of the service starts and dies.
 *
 * One image runs several processes, one per `src/main.<name>.ts`. Each of them
 * has to do the same three things in the same order, and the order is the
 * whole rule:
 *
 * 1. Name its runtime in `RUNTIME_NAME`, because `app.module.ts` reads that
 *    name **at import** to decide which modules to load and the environment
 *    validator reads it to decide which variables to require.
 * 2. Configure logging, before anything is logged and before Nest builds a
 *    logger of its own.
 * 3. Only then import `app.module.ts` and build the context.
 */
export default class RuntimeContext {
    /**
     * Builds the application context of a runtime without an HTTP server.
     *
     * Shutdown hooks are left to the caller: a worker orders its own shutdown,
     * and the framework's hooks would disconnect the database while it is still
     * writing back.
     *
     * @param runtime - The process being started.
     * @returns The application context, with only that runtime's modules.
     */
    public static async create(runtime: RuntimeName): Promise<INestApplicationContext> {
        const { AppModule } = await RuntimeContext.prepare(runtime);

        return await NestFactory.createApplicationContext(AppModule, { bufferLogs: false });
    }

    /**
     * Builds the HTTP application of a runtime.
     *
     * Unlike the workers, an HTTP process has nothing of its own to finish on a
     * signal beyond the requests in flight, so the framework's shutdown hooks
     * are enabled: they stop accepting connections before the database closes.
     * The server is built before the configuration module exists, so what it
     * reads of the environment (`BODY_LIMIT_BYTES`, `TRUST_PROXY`) goes
     * through the same validator, with its defaults and limits.
     *
     * @param runtime - The process being started.
     * @returns The HTTP application, not yet listening.
     */
    public static async createHttp(runtime: RuntimeName): Promise<NestFastifyApplication> {
        const { AppModule } = await RuntimeContext.prepare(runtime);
        const environment = EnvironmentValidator.validate(runtime, process.env);
        const app = await NestFactory.create<NestFastifyApplication>(AppModule, RuntimeContext.httpAdapter(environment.BODY_LIMIT_BYTES as number, environment.TRUST_PROXY as boolean), { bufferLogs: false });

        RuntimeContext.configureHttp(app);
        app.enableShutdownHooks();

        return app;
    }

    /**
     * The Fastify server every HTTP process runs on: query strings read with
     * `qs`, the body limit and whether to trust a proxy. The tests build
     * their server with it too, so that they exercise what runs.
     *
     * @param bodyLimit - The largest body, in bytes (`BODY_LIMIT_BYTES`).
     * @param trustProxy - Whether to read the client address from `X-Forwarded-For` (`TRUST_PROXY`).
     * @returns The adapter.
     */
    public static httpAdapter(bodyLimit: number, trustProxy: boolean): FastifyAdapter {
        return new FastifyAdapter({
            routerOptions: { querystringParser: (str: string) => qs.parse(str) },
            bodyLimit,
            trustProxy,
        });
    }

    /**
     * What every HTTP application gets before it listens: the security headers.
     *
     * @param app - The HTTP application.
     */
    public static configureHttp(app: NestFastifyApplication): void {
        SecurityHeaders.apply(app);
    }

    /**
     * Runs an entry point, and exits non-zero when it throws.
     *
     * @param label - The logging context of the entry point.
     * @param bootstrap - What the entry point does.
     */
    public static run(label: string, bootstrap: () => Promise<void>): void {
        bootstrap().catch((error: unknown) => {
            Logger.error(
                error instanceof Error ? error.message : String(error),
                error instanceof Error ? error.stack : undefined,
                label,
            );

            process.exit(1);
        });
    }

    /**
     * Runs something once, on the first of these signals.
     *
     * For a process that orders its own shutdown: the consumer has to stop
     * taking messages and finish the ones it holds before the database it
     * writes them to is disconnected, and hooks that all run at once give no
     * such order.
     *
     * @param signals - The signals to stop on.
     * @param stop - What to do when one arrives.
     * @returns Resolves once the stopping has finished.
     */
    public static async stopOn(
        signals: readonly NodeJS.Signals[],
        stop: (signal: NodeJS.Signals) => Promise<void>,
    ): Promise<void> {
        await new Promise<void>((resolve) => {
            let stopping = false;

            for (const signal of signals) {
                process.on(signal, () => {
                    if (stopping) return;

                    stopping = true;

                    stop(signal)
                        .catch((error: unknown) => {
                            Logger.error(
                                error instanceof Error ? error.message : String(error),
                                error instanceof Error ? error.stack : undefined,
                                "Shutdown",
                            );
                        })
                        .finally(resolve);
                });
            }
        });
    }

    /**
     * Names the runtime, configures logging and only then imports the module tree.
     *
     * @param runtime - The process being started.
     * @returns The application module, loaded for that runtime.
     */
    private static async prepare(runtime: RuntimeName): Promise<typeof import("../app.module")> {
        process.env.RUNTIME_NAME = runtime;

        LoggingConfig.configure();

        return await import("../app.module");
    }
}
