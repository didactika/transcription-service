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
| `TranscriptionsController.cancel` | controller | `src/modules/requests/transcriptions.controller.ts:95` | yes |
| `RequestsService.cancel` | service | `src/modules/requests/requests.service.ts:104` | yes |
| `RequestsService.cancelOrder` | service | `src/modules/requests/requests.service.ts:118` | yes |
| `RequestLedger.cancel` | ledger | `src/modules/requests/request-ledger.ts:102` | yes |
| `RequestLedger.forgetWork` | ledger | `src/modules/requests/request-ledger.ts:124` | yes |
| `CancelTranscriptionOrderSchema` | schema | `src/modules/requests/request.schemas.ts:52` | yes |

## Tests

| Test | Covers | Location |
| --- | --- | --- |
| cancels a request, erases what is left of it and skips the windows that had not started | main flow | `tests/integration/transcriptions.spec.ts:199` |
| erases the result of a completed request when it is canceled | RN-014 | `tests/integration/transcriptions.spec.ts:219` |
| cancels a request whichever order arrives first | RN-009, A2 | `tests/integration/orders.spec.ts:108` |
