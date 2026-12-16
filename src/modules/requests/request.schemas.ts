import { z } from "zod";
import { PageQuerySchema } from "../../shared/http/page-query.schema";

/** A language code as the catalogue writes it: ISO 639-1 or 639-3, with an optional region. */
export const LanguageCodeSchema = z.string().trim().toLowerCase().regex(/^[a-z]{2,3}(-[a-z0-9]{2,8})?$/, "must be a language code such as es or pt-br");

/** The `request` object: who asks and how they will recognise the answer. */
export const RequestObjectSchema = z.object({
    uuid: z.uuid().optional(),
    reference: z.string().max(200).optional(),
    priority: z.enum(["high", "normal", "low"]).default("normal"),
}).strict();

/** Where the medium is. Only HTTPS addresses are read. */
export const MediaSchema = z.object({
    url: z.url({ protocol: /^https?$/ }).max(4096),
    content_type: z.string().max(255).optional(),
    duration_seconds: z.number().positive().optional(),
}).strict();

/**
 * Where the medium is, in an order: the address may be left out, and is then
 * asked for with `media_requested` when the request reaches its turn and given
 * with `provide_media`, so that it is valid when it is read.
 */
export const OrderMediaSchema = MediaSchema.extend({
    url: z.url({ protocol: /^https?$/ }).max(4096).optional(),
}).strict();

/** How the speech is read and how the segments are shaped. */
export const OptionsSchema = z.object({
    languages: z.array(LanguageCodeSchema).max(16).default([]),
    word_timestamps: z.boolean().default(false),
    segmentation: z.object({
        max_chars: z.number().int().min(10).max(1000).optional(),
        max_seconds: z.number().positive().max(60).optional(),
    }).strict().default({}),
}).strict();

/** The body of `POST /v1/transcriptions`, the same as the order without its envelope. */
export const TranscriptionBodySchema = z.object({
    request: RequestObjectSchema.default({ priority: "normal" }),
    media: MediaSchema,
    options: OptionsSchema.default({ languages: [], word_timestamps: false, segmentation: {} }),
}).strict();

/** The envelope every message carries. */
const EnvelopeSchema = z.object({
    uuid: z.uuid(),
    fired_at: z.iso.datetime({ offset: true }),
});

/** The order `transcribe_media`: the same body, with the envelope and a required `request.uuid`. */
export const TranscribeMediaOrderSchema = EnvelopeSchema.extend({
    request: RequestObjectSchema.extend({ uuid: z.uuid() }),
    media: OrderMediaSchema,
    options: OptionsSchema.default({ languages: [], word_timestamps: false, segmentation: {} }),
});

/** The order `provide_media`: the address of the medium of a request that asked for it with `media_requested`. */
export const ProvideMediaOrderSchema = EnvelopeSchema.extend({
    request: z.object({ uuid: z.uuid() }),
    media: MediaSchema,
});

/** The order `cancel_transcription`. */
export const CancelTranscriptionOrderSchema = EnvelopeSchema.extend({
    request: z.object({ uuid: z.uuid() }),
});

/** The filters of `GET /v1/transcriptions`. */
export const TranscriptionListQuerySchema = PageQuerySchema.extend({
    status: z.enum(["queued", "awaiting_media", "preparing", "prepared", "transcribing", "assembling", "completed", "rejected", "failed", "canceled"]).optional(),
    reference: z.string().max(200).optional(),
}).strict();

/** The shape of `GET /v1/transcriptions/{uuid}/result`. */
export const ResultQuerySchema = z.object({
    format: z.enum(["json", "vtt", "srt", "text"]).default("json"),
    words: z.enum(["true", "false"]).default("false").transform((value) => value === "true"),
}).strict();
