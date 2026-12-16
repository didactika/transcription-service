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
| `RequestsService.cancel`, `owned`, `cancelOrders` | service | `src/modules/requests/requests.service.ts` |
| `OrderIntakeRunner` | job runner | `src/modules/requests/order-intake.runner.ts` |
| `RequestLedger.cancel`, `closeWork` | ledger | `src/modules/requests/request-ledger.ts` |
| `SkipReasons`, `RequestEndedError` | jobs of an ended request | `src/modules/transcription/skip-reasons.ts`, `request-ended.error.ts` |
| `CancelTranscriptionOrderSchema` | schema | `src/modules/requests/request.schemas.ts` |

## Sequence

![Sequence](./sequence.svg)

## Contracts

| Operation | Input | Output | Errors |
| --- | --- | --- | --- |
| `DELETE /v1/transcriptions/{uuid}` | uuid | `202` the request, canceled or as it ended | `400`, `401`, `403`, `404 not_found` (also a request of another requester with `transcriptions:read_all`), `429` |
| `<namespace>.cancel_transcription` | `uuid`, `fired_at`, `request.uuid` | `transcription_canceled`, for a request canceled now or not known yet | acknowledged without effect: off schema, bad signature, repeated, request already ended or past its retention |

## Data touched

| Table or entity | Operation |
| --- | --- |
| `transcription.request` | update to `CANCELED` while still being worked on (address forgotten, history `canceled`), or insert `CANCELED` (`canceled_before_arrival`) |
| `transcription.request_tombstone` | read, to leave alone a request past its retention |
| `transcription.media_window` | delete |
| `operations.engine_call` | update the calls still `started` or `retrying` to `failed` |
| `operations.process_queue` | update queued plan, windows and assembly to `SKIPPED` (`request_canceled`), freeing their key; insert `MEDIA_RELEASE` |
| `operations.audit_log` | insert `cancel_transcription` (HTTP) |
| `resilientmq.outbox_events` | insert `transcription_canceled` |
