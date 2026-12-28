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
| `TranscriptionsController.cancel` | controller | `src/modules/requests/transcriptions.controller.ts:107` | yes |
| `RequestsService.cancel` | service | `src/modules/requests/requests.service.ts:168` | yes |
| `RequestsService.owned` | service | `src/modules/requests/requests.service.ts:330` | yes |
| `RequestsService.cancelOrders` | service | `src/modules/requests/requests.service.ts:118` | yes |
| `RequestLedger.cancel` | ledger | `src/modules/requests/request-ledger.ts:158` | yes |
| `RequestLedger.closeWork` | ledger | `src/modules/requests/request-ledger.ts:629` | yes |
| `SkipReasons.of` | domain | `src/modules/transcription/skip-reasons.ts:12` | yes |
| `RequestEndedError` | domain | `src/modules/transcription/request-ended.error.ts:4` | yes |
| `CancelTranscriptionOrderSchema` | schema | `src/modules/requests/request.schemas.ts:121` | yes |

## Tests

| Test | Covers | Location |
| --- | --- | --- |
| cancels a request, erases what is left of it and skips the windows that had not started | S1, main flow | `tests/integration/transcriptions.spec.ts:542` |
| leaves a completed request as it is when it is canceled, with its result and without transcription_canceled | S2, A2, RN-014 | `tests/integration/transcriptions.spec.ts:566` |
| gives no result for a canceled transcription, and keeps it canceled when asked to cancel again | S3, A2 | `tests/integration/api-edges.spec.ts:132` |
| cancels a request whichever order arrives first | S4, A1, A3, RN-009 | `tests/integration/orders.spec.ts:124` |
| records the orders of the bus in batches and applies them in one pass of the worker, cancellations first | S5, A1 | `tests/integration/transcriptions.spec.ts:251` |
| keeps a tombstone of a request past its retention, so that its request.uuid transcribes nothing again | S6, A4 | `tests/integration/request-lifecycle.spec.ts:154` |
| cancels once when a transcription is canceled several times at once | S7, A5 | `tests/integration/api-edges.spec.ts:109` |
| lets transcriptions:read_all read the transcriptions of others, never cancel them nor take their request.uuid | S8, E3 | `tests/integration/api-edges.spec.ts:117` |
| releases a medium prepared for a request canceled meanwhile, also when none of its languages has a model | S9, step 6 | `tests/integration/request-lifecycle.spec.ts:91` |
| releases a medium read again for a request canceled meanwhile | S9, step 6 | `tests/integration/request-lifecycle.spec.ts:107` |
| releases the dedupe key of skipped work, so the same work can be queued again | step 4 | `tests/integration/queue-leases.spec.ts:67` |
| the guard of the API routes: `401` and `429`, shown with the list | E1 | `tests/integration/rate-limits.spec.ts:51` |
| No automated test of a `uuid` that is not one | E2 | — |
| acknowledges and ignores an order that does not follow its schema (shown with `transcribe_media`; every order is handled the same way) | E4 | `tests/integration/orders.spec.ts:166` |
