import { z } from "zod";
import { ApiEnvironmentSchema } from "./api.schema";
import { AuthEnvironmentSchema } from "./auth.schema";
import { BrokerEnvironmentSchema } from "./broker.schema";
import { DatabaseEnvironmentSchema } from "./database.schema";
import { EngineEnvironmentSchema } from "./engine.schema";
import { EventsEnvironmentSchema } from "./events.schema";
import { MessageSecurityEnvironmentSchema } from "./message-security.schema";
import { SchedulingEnvironmentSchema } from "./scheduling.schema";
import { ServiceEnvironmentSchema } from "./service.schema";
import { SubscriberEnvironmentSchema } from "./subscriber.schema";
import { TranscriptionEnvironmentSchema } from "./transcription.schema";
import { WorkerEnvironmentSchema } from "./worker.schema";
import type { EnvironmentSection } from "../../types/config/environment-section.types";
import type { RuntimeName } from "../../types/config/runtime.types";

const BASE: readonly EnvironmentSection[] = [ServiceEnvironmentSchema, DatabaseEnvironmentSchema];

/**
 * The concerns each runtime reads. A runtime never asks for a variable it does
 * not use: the publisher knows nothing of the API, the API nothing of the
 * broker, and only the worker and the API talk to the engine.
 */
const SECTIONS: Record<RuntimeName, readonly EnvironmentSection[]> = {
    api: [...BASE, ApiEnvironmentSchema, AuthEnvironmentSchema, EventsEnvironmentSchema, MessageSecurityEnvironmentSchema, TranscriptionEnvironmentSchema, EngineEnvironmentSchema, SchedulingEnvironmentSchema],
    worker: [...BASE, EventsEnvironmentSchema, MessageSecurityEnvironmentSchema, WorkerEnvironmentSchema, TranscriptionEnvironmentSchema, EngineEnvironmentSchema, SchedulingEnvironmentSchema],
    publisher: [...BASE, EventsEnvironmentSchema, BrokerEnvironmentSchema],
    subscriber: [...BASE, EventsEnvironmentSchema, MessageSecurityEnvironmentSchema, BrokerEnvironmentSchema, SubscriberEnvironmentSchema, TranscriptionEnvironmentSchema],
    keys: [ServiceEnvironmentSchema],
};

const EVERY_SECTION: readonly EnvironmentSection[] = [
    ServiceEnvironmentSchema,
    DatabaseEnvironmentSchema,
    ApiEnvironmentSchema,
    AuthEnvironmentSchema,
    EventsEnvironmentSchema,
    MessageSecurityEnvironmentSchema,
    WorkerEnvironmentSchema,
    SchedulingEnvironmentSchema,
    TranscriptionEnvironmentSchema,
    EngineEnvironmentSchema,
    SubscriberEnvironmentSchema,
];

/**
 * The schema of the environment of each runtime, built from its concerns.
 */
export default class RuntimeSchema {
    /**
     * The concerns of a runtime; every concern but the broker when no runtime is
     * named, which is the test process.
     *
     * @param runtime - The runtime, or nothing for the test process.
     * @returns The sections.
     */
    public static sectionsFor(runtime?: RuntimeName): readonly EnvironmentSection[] {
        return runtime ? SECTIONS[runtime] : EVERY_SECTION;
    }

    /**
     * The schema of a runtime.
     *
     * @param runtime - The runtime, or nothing for the test process.
     * @returns One object schema with the variables of every concern.
     */
    public static for(runtime?: RuntimeName): z.ZodObject {
        return z.object(this.sectionsFor(runtime).reduce((shape, section) => ({ ...shape, ...section.shape }), {}));
    }
}
