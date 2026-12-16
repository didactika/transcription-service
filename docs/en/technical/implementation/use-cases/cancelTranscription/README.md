---
id: UC-006
name: cancelTranscription
title: Cancel a transcription
status: draft
origin: code
sourceOfTruth: code
---

# UC-006 Cancel a transcription — implementation

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | [Requirements](../../../requirements/use-cases/cancelTranscription/README.md) | [Analysis](../../../analysis/use-cases/cancelTranscription/README.md) | [Design](../../../design/use-cases/cancelTranscription/README.md) | **Implementation** | [Tests](../../../implementation/use-cases/cancelTranscription/README.md#tests) |

Design: [README](../../../design/use-cases/cancelTranscription/README.md)

## Code

| Element | Kind | Location | Verified |
| --- | --- | --- | --- |
| `TranscriptionsController.cancel` | controller | `src/modules/requests/transcriptions.controller.ts:100` | yes |
| `RequestsService.cancel` | service | `src/modules/requests/requests.service.ts:163` | yes |
| `RequestsService.cancelOrders` | service | `src/modules/requests/requests.service.ts:117` | yes |
| `RequestLedger.cancel` | ledger | `src/modules/requests/request-ledger.ts:151` | yes |
| `RequestLedger.closeWork` | ledger | `src/modules/requests/request-ledger.ts:621` | yes |
| `SkipReasons` | ledger | `src/modules/transcription/skip-reasons.ts:5` | yes |
| `CancelTranscriptionOrderSchema` | schema | `src/modules/requests/request.schemas.ts:67` | yes |

## Tests

| Test | Covers | Location |
| --- | --- | --- |
| cancels a request, erases what is left of it and skips the windows that had not started | main flow | `tests/integration/transcriptions.spec.ts:499` |
| leaves a completed request as it is when it is canceled, with its result and without transcription_canceled | RN-014, A1 | `tests/integration/transcriptions.spec.ts:523` |
| cancels a request whichever order arrives first | RN-009, A2 | `tests/integration/orders.spec.ts:124` |
| keeps a tombstone of a request past its retention, so that its request.uuid transcribes nothing again | A3 | `tests/integration/request-lifecycle.spec.ts:153` |
