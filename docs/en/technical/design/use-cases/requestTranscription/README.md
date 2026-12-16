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
| `RequestsService.submit`, `store` | service | `src/modules/requests/requests.service.ts` |
| `MediaAddress.check` | validation | `src/modules/requests/media-address.ts` |
| `TranscriptionBodySchema` | schema | `src/modules/requests/request.schemas.ts` |
| `AuthGuard` with `@RequireScope("transcriptions:write")` | security | `src/modules/auth/auth.guard.ts` |

## Sequence

![Sequence](./sequence.svg)

## Contracts

| Operation | Input | Output | Errors |
| --- | --- | --- | --- |
| `POST /v1/transcriptions` | `request` (`uuid`, `reference`, `priority`), `media` (`url`, `content_type`, `duration_seconds`), `options` (`languages`, `word_timestamps`, `segmentation`) | `201` new or `200` repeated, with the request | `400` schema, `401`, `403` scope, `409 request_uuid_taken` or `request_uuid_expired`, `422 media_host_not_allowed` |

## Data touched

| Table or entity | Operation |
| --- | --- |
| `transcription.request` | insert or read |
| `operations.process_queue` | insert `TRANSCRIPTION_PLAN` |
| `operations.audit_log` | insert |
