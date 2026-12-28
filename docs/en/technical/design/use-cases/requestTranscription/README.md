---
id: UC-001
name: requestTranscription
title: Ask for a transcription
status: draft
origin: code
sourceOfTruth: code
---

# UC-001 Ask for a transcription — design realization

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | [Requirements](../../../requirements/use-cases/requestTranscription/README.md) | [Analysis](../../../analysis/use-cases/requestTranscription/README.md) | **Design** | [Implementation](../../../implementation/use-cases/requestTranscription/README.md) | [Tests](../../../implementation/use-cases/requestTranscription/README.md#tests) |

Analysis: [README](../../../analysis/use-cases/requestTranscription/README.md)

## Elements

| Design element | Kind | Code target |
| --- | --- | --- |
| `TranscriptionsController.create` | HTTP route | `src/modules/requests/transcriptions.controller.ts` |
| `AuthGuard`, `RequestLimiter`, `@RequireScope("transcriptions:write")` | security | `src/modules/auth/auth.guard.ts`, `request-limiter.ts` |
| `TranscriptionBodySchema` | schema | `src/modules/requests/request.schemas.ts` |
| `RequestsService.submit`, `store`, `repeated` | service | `src/modules/requests/requests.service.ts` |
| `MediaAddress.check` | validation | `src/modules/requests/media-address.ts` |
| `OptionsCheck.verify` | validation | `src/modules/requests/options-check.ts` |
| `EngineClient.checkOptions` | client | `src/modules/engine/engine.client.ts` |
| `Catalogue.check` (`POST /engine/v1/options`) | engine | `engine/speech_engine/catalogue.py` |
| `RequestLedger.open` | ledger | `src/modules/requests/request-ledger.ts` |
| `QueuePriority.plan` | queue order | `src/modules/requests/queue-priority.ts` |
| `AuditService.record` | audit | `src/modules/audit/audit.service.ts` |
| `RequestViews.transcription` | view | `src/modules/requests/request.views.ts` |

## Sequence

### Checking the request

![Checking the request](./sequence.svg)

### Storing it

![Storing it](./sequence-store.svg)

## Contracts

| Operation | Input | Output | Errors |
| --- | --- | --- | --- |
| `POST /v1/transcriptions` | `request` (`uuid`, `reference`, `priority`), `media` (`url`, `content_type`, `duration_seconds`), `options` (`languages`, `word_timestamps`, `segmentation`, `transcript_mode`, `region_max_seconds`) | `201` new or `200` repeated, with the request | `400 invalid_request` schema, `401 unauthorized`, `403 insufficient_scope`, `409 request_uuid_taken` or `request_uuid_expired`, `413 payload_too_large`, `415 unsupported_media_type`, `422 media_host_not_allowed`, `422 option_unsupported` with `allowed`, `429 rate_limited` |

## Data touched

| Table or entity | Operation |
| --- | --- |
| `transcription.request` | read; insert `QUEUED`, `waiting_for` `pipeline`, history `queued` |
| `transcription.request_tombstone` | read, to refuse a `request.uuid` past its retention |
| `operations.process_queue` | insert `TRANSCRIPTION_PLAN`, priority from `QueuePriority.plan` |
| `operations.audit_log` | insert `request_transcription` (in batches, after the answer) |
