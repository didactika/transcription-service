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
| `RequestsService.cancel`, `cancelOrder` | service | `src/modules/requests/requests.service.ts` |
| `RequestLedger.cancel`, `forgetWork` | ledger | `src/modules/requests/request-ledger.ts` |

## Sequence

![Sequence](./sequence.svg)

## Contracts

| Operation | Input | Output | Errors |
| --- | --- | --- | --- |
| `DELETE /v1/transcriptions/{uuid}` | uuid | `202` the request | `401`, `403`, `404` |
| `<namespace>.cancel_transcription` | `uuid`, `fired_at`, `request.uuid` | `transcription_canceled` | acknowledged without effect: off schema, repeated |

## Data touched

| Table or entity | Operation |
| --- | --- |
| `transcription.request` | update to `CANCELED`, or insert canceled |
| `transcription.media_window` | delete |
| `transcription.transcript` | delete |
| `operations.process_queue` | insert `MEDIA_RELEASE` |
| `resilientmq.outbox_events` | insert `transcription_canceled` |
