---
id: UC-006
name: cancelTranscription
title: Cancel a transcription
status: draft
origin: code
sourceOfTruth: code
---

# UC-006 Cancel a transcription — design realization

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | [Requirements](../../../requirements/use-cases/cancelTranscription/README.md) | [Analysis](../../../analysis/use-cases/cancelTranscription/README.md) | **Design** | [Implementation](../../../implementation/use-cases/cancelTranscription/README.md) | [Tests](../../../implementation/use-cases/cancelTranscription/README.md#tests) |

Analysis: [README](../../../analysis/use-cases/cancelTranscription/README.md)

## Elements

| Design element | Kind | Code target |
| --- | --- | --- |
| `TranscriptionsController.cancel` | HTTP route | `src/modules/requests/transcriptions.controller.ts` |
| `RequestsService.cancel`, `cancelOrders` | service | `src/modules/requests/requests.service.ts` |
| `RequestLedger.cancel`, `closeWork` | ledger | `src/modules/requests/request-ledger.ts` |

## Sequence

![Sequence](./sequence.svg)

## Contracts

| Operation | Input | Output | Errors |
| --- | --- | --- | --- |
| `DELETE /v1/transcriptions/{uuid}` | uuid | `202` the request, canceled or as it ended | `401`, `403`, `404` |
| `<namespace>.cancel_transcription` | `uuid`, `fired_at`, `request.uuid` | `transcription_canceled`, only for a request canceled now | acknowledged without effect: off schema, repeated, request already ended or past its retention |

## Data touched

| Table or entity | Operation |
| --- | --- |
| `transcription.request` | update to `CANCELED` while still being worked on, or insert canceled |
| `transcription.request_tombstone` | read, to leave alone a request past its retention |
| `transcription.media_window` | delete |
| `operations.engine_call` | update the calls still open to `failed` |
| `operations.process_queue` | update queued jobs to `SKIPPED` (`request_canceled`), insert `MEDIA_RELEASE` |
| `resilientmq.outbox_events` | insert `transcription_canceled` |
