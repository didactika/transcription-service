import { z } from "zod";
import { PageQuerySchema } from "../../shared/http/page-query.schema";
import StorableText from "../../shared/utils/storable-text.utils";


/**
 * Free text of a requester, at most `max` characters, that can be stored as it
 * came: without NUL characters nor broken UTF-16.
 *
 * @param max - The most characters.
 * @returns The schema.
 */
export const textSchema = (max: number): z.ZodString => z.string().max(max).refine((value) => StorableText.is(value), "must be text without NUL characters or broken UTF-16");

/** A language code as the catalogue writes it: ISO 639-1 or 639-3, with an optional region. */
export const LanguageCodeSchema = z.string().trim().toLowerCase().regex(/^[a-z]{2,3}(-[a-z0-9]{2,8})?$/, "must be a language code such as es or pt-br");

/** The address of a medium: an absolute HTTP(S) address, without NUL characters. */
const MediaUrlSchema = z.url({ protocol: /^https?$/ }).max(4096).refine((value) => StorableText.is(value), "must be an address without NUL characters");

/** What the `request` object holds. */
const REQUEST_SHAPE = {
    uuid: z.uuid().optional(),
    reference: textSchema(200).optional(),
    priority: z.enum(["high", "normal", "low"]).default("normal"),
};

/** What the `media` object holds. */
const MEDIA_SHAPE = {
    url: MediaUrlSchema,
    content_type: textSchema(255).optional(),
    duration_seconds: z.number().positive().optional(),
};

/** What the `options.segmentation` object holds. */
const SEGMENTATION_SHAPE = {
    max_chars: z.number().int().min(10).max(1000).optional(),
    max_seconds: z.number().positive().max(60).optional(),
};

/**
 * The style of a transcript: `verbatim` keeps fillers, false starts and
 * repetitions; `clean` leaves them out. Only the models that write it take
 * `clean` (Cohere Transcribe 2.0); the engine refuses it for any other.
 */
export const TranscriptModeSchema = z.enum(["verbatim", "clean"]);

/**
 * The longest region of speech the engine cuts, in seconds. The engine bounds
 * it by the clip of its models (35 s for Cohere Transcribe 2.0, 30 s for
 * Whisper) and refuses what they cannot take; this bound only keeps the
 * number sane.
 */
export const RegionMaxSecondsSchema = z.number().positive().max(600);

/** The `request` object: who asks and how they will recognise the answer. */
export const RequestObjectSchema = z.strictObject(REQUEST_SHAPE);

/** Where the medium is. Only HTTPS addresses are read. */
export const MediaSchema = z.strictObject(MEDIA_SHAPE);

/** How the speech is read and how the segments are shaped. */
export const OptionsSchema = z.strictObject({
    languages: z.array(LanguageCodeSchema).max(16).default([]),
    word_timestamps: z.boolean().default(false),
    segmentation: z.strictObject(SEGMENTATION_SHAPE).default({}),
    transcript_mode: TranscriptModeSchema.default("verbatim"),
    region_max_seconds: RegionMaxSecondsSchema.optional(),
});

/** The body of `POST /v1/transcriptions`, the same as the order without its envelope. */
export const TranscriptionBodySchema = z.strictObject({
    request: RequestObjectSchema.default({ priority: "normal" }),
    media: MediaSchema,
    options: OptionsSchema.default({ languages: [], word_timestamps: false, segmentation: {}, transcript_mode: "verbatim" }),
});

/**
 * The envelope every message carries. Orders are read tolerantly: a field this
 * version does not know, at any level, is dropped, so that a sender may add
 * fields before this service reads them.
 */
const EnvelopeSchema = z.object({
    uuid: z.uuid(),
    fired_at: z.iso.datetime({ offset: true }),
});

/**
 * The options of an order: the same as those of the API, read tolerantly. An
 * order without `transcript_mode` or `region_max_seconds` is stored as before,
 * without them, and is transcribed `verbatim` with the regions of the engine.
 */
const OrderOptionsSchema = z.object({
    languages: z.array(LanguageCodeSchema).max(16).default([]),
    word_timestamps: z.boolean().default(false),
    segmentation: z.object(SEGMENTATION_SHAPE).default({}),
    transcript_mode: TranscriptModeSchema.optional(),
    region_max_seconds: RegionMaxSecondsSchema.optional(),
});

/**
 * Where the medium is, in an order: the address may be left out, and is then
 * asked for with `media_requested` when the request reaches its turn and given
 * with `provide_media`, so that it is valid when it is read.
 */
export const OrderMediaSchema = z.object({ ...MEDIA_SHAPE, url: MediaUrlSchema.optional() });

/** The order `transcribe_media`: the same body, with the envelope and a required `request.uuid`. */
export const TranscribeMediaOrderSchema = EnvelopeSchema.extend({
    request: z.object({ ...REQUEST_SHAPE, uuid: z.uuid() }),
    media: OrderMediaSchema,
    options: OrderOptionsSchema.default({ languages: [], word_timestamps: false, segmentation: {} }),
});

/** The order `provide_media`: the address of the medium of a request that asked for it with `media_requested`. */
export const ProvideMediaOrderSchema = EnvelopeSchema.extend({
    request: z.object({ uuid: z.uuid() }),
    media: z.object(MEDIA_SHAPE),
});

/** The order `cancel_transcription`. */
export const CancelTranscriptionOrderSchema = EnvelopeSchema.extend({
    request: z.object({ uuid: z.uuid() }),
});

/** The filters of `GET /v1/transcriptions`. */
export const TranscriptionListQuerySchema = PageQuerySchema.extend({
    status: z.enum(["queued", "awaiting_media", "preparing", "prepared", "transcribing", "assembling", "completed", "rejected", "failed", "canceled"]).optional(),
    reference: textSchema(200).optional(),
}).strict();

/** The position a cursor of `GET /v1/transcriptions` resumes from, and the size of the list it counted. */
export const TranscriptionCursorSchema = z.object({
    created_at: z.iso.datetime(),
    uuid: z.uuid(),
    total: z.string().regex(/^\d{1,15}$/),
});

/** The shape of `GET /v1/transcriptions/{uuid}/result`. */
export const ResultQuerySchema = z.strictObject({
    format: z.enum(["json", "vtt", "srt", "text"]).default("json"),
    words: z.enum(["true", "false"]).default("false").transform((value) => value === "true"),
});
