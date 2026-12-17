import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, Req, Res } from "@nestjs/common";
import { RequestSource } from "@prisma/client";
import { HalPages } from "../../shared/http/hal-pages";
import { CurrentIdentity, RequireScope } from "../auth/auth.decorators";
import { AuditService } from "../audit/audit.service";
import { ResultQuerySchema, TranscriptionBodySchema, TranscriptionListQuerySchema } from "./request.schemas";
import RequestViews from "./request.views";
import type { Requester, TranscriptionView } from "../../types/requests/requests.types";
import { RequestsService } from "./requests.service";
import { OptionsCheck } from "./options-check";
import type { Identity } from "../../types/auth/identity.types";
import type { ReplyLike } from "../../types/http/http.types";
import type { HalPage } from "../../types/http/hal.types";
import type { RequestLike } from "../../types/http/problem.types";

/**
 * `/v1/transcriptions`: the same requests as the orders, and the reading of their
 * status, history and result.
 */
@Controller("v1/transcriptions")
export class TranscriptionsController {
    public constructor(
        private readonly requests: RequestsService,
        private readonly audit: AuditService,
        private readonly hal: HalPages,
        private readonly options: OptionsCheck,
    ) {}

    /**
     * Asks for a transcription. A repeated `request.uuid` answers 200 with the
     * request that already exists and creates no new work. Options the models
     * of the engine cannot do are refused first (see {@link OptionsCheck}).
     *
     * @param identity - Who asks.
     * @param body - The request, as in the order `transcribe_media`.
     * @param reply - The reply, to set 201 or 200.
     */
    @Post()
    @RequireScope("transcriptions:write")
    public async create(@CurrentIdentity() identity: Identity, @Body() body: unknown, @Res() reply: ReplyLike): Promise<void> {
        const parsed = TranscriptionBodySchema.parse(body);

        await this.options.verify(parsed.options);

        const submission = await this.requests.submit(TranscriptionsController.requester(identity), parsed);

        if (submission.created) {
            this.audit.record({ subject: identity.subject, action: "request_transcription", target: "transcription", targetUuid: submission.request.uuid, result: "ok" });
        }

        reply.status(submission.created ? 201 : 200).header("content-type", "application/json").send(RequestViews.transcription(submission.request));
    }

    /**
     * Lists transcriptions, newest first, by status or by `reference`.
     *
     * @param identity - Who asks.
     * @param query - Filters and page.
     * @param request - The request, whose address the links repeat.
     * @returns One page in HAL.
     */
    @Get()
    @RequireScope("transcriptions:read")
    public async list(@CurrentIdentity() identity: Identity, @Query() query: unknown, @Req() request: RequestLike): Promise<HalPage<TranscriptionView>> {
        return this.hal.page(await this.requests.list(TranscriptionsController.requester(identity), TranscriptionListQuerySchema.parse(query)), request.url ?? "/v1/transcriptions");
    }

    /**
     * Reads a transcription: status, history, languages and failure.
     *
     * @param identity - Who asks.
     * @param uuid - The `request.uuid`.
     * @returns The transcription.
     */
    @Get(":uuid")
    @RequireScope("transcriptions:read")
    public async get(@CurrentIdentity() identity: Identity, @Param("uuid", ParseUUIDPipe) uuid: string): Promise<TranscriptionView> {
        return await this.requests.get(TranscriptionsController.requester(identity), uuid);
    }

    /**
     * Reads the result in JSON, WebVTT, SubRip or plain text.
     *
     * @param identity - Who asks.
     * @param uuid - The `request.uuid`.
     * @param query - Format and words.
     * @param reply - The reply, to set the content type.
     */
    @Get(":uuid/result")
    @RequireScope("transcriptions:read")
    public async result(@CurrentIdentity() identity: Identity, @Param("uuid", ParseUUIDPipe) uuid: string, @Query() query: unknown, @Res() reply: ReplyLike): Promise<void> {
        const result = await this.requests.result(TranscriptionsController.requester(identity), uuid, ResultQuerySchema.parse(query));

        reply.status(200).header("content-type", result.contentType).send(result.body);
    }

    /**
     * Cancels a transcription and erases what is left of it.
     *
     * @param identity - Who asks.
     * @param uuid - The `request.uuid`.
     * @returns The transcription after the cancellation.
     */
    @Delete(":uuid")
    @HttpCode(202)
    @RequireScope("transcriptions:write")
    public async cancel(@CurrentIdentity() identity: Identity, @Param("uuid", ParseUUIDPipe) uuid: string): Promise<TranscriptionView> {
        const view = await this.requests.cancel(TranscriptionsController.requester(identity), uuid);

        this.audit.record({ subject: identity.subject, action: "cancel_transcription", target: "transcription", targetUuid: uuid, result: "ok" });

        return view;
    }

    private static requester(identity: Identity): Requester {
        return { subject: identity.subject, source: RequestSource.api, seesAll: identity.scopes.has("transcriptions:read_all") };
    }
}
