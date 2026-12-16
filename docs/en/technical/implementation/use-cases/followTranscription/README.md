---
id: UC-004
name: followTranscription
title: Follow transcriptions
status: draft
origin: code
sourceOfTruth: code
---

# UC-004 Follow transcriptions — implementation

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | [Requirements](../../../requirements/use-cases/followTranscription/README.md) | [Analysis](../../../analysis/use-cases/followTranscription/README.md) | [Design](../../../design/use-cases/followTranscription/README.md) | **Implementation** | [Tests](../../../implementation/use-cases/followTranscription/README.md#tests) |

Design: [README](../../../design/use-cases/followTranscription/README.md)

## Code

| Element | Kind | Location | Verified |
| --- | --- | --- | --- |
| `TranscriptionsController.get`, `list` | controller | `src/modules/requests/transcriptions.controller.ts:70`, `:57` | yes |
| `RequestsService.get` | service | `src/modules/requests/requests.service.ts:177` | yes |
| `RequestsService.list` | service | `src/modules/requests/requests.service.ts:193` | yes |
| `RequestsService.visible` | rule | `src/modules/requests/requests.service.ts:305` | yes |
| `RequestViews` | view | `src/modules/requests/request.views.ts` | yes |
| Cursors | utility | `src/shared/utils/cursor.utils.ts` | yes |

## Tests

| Test | Covers | Location |
| --- | --- | --- |
| lists by status and by reference, page by page, and shows each requester only its own | main flow, RN-007 | `tests/integration/transcriptions.spec.ts:564` |
| tells at every step what the request is doing and what it waits for | RF-004 | `tests/integration/request-lifecycle.spec.ts:58` |
| counts a list walked by cursor once, on its first page | RF-004 | `tests/integration/request-lifecycle.spec.ts:236` |
| writes and reads cursors and refuses foreign ones | A2 | `tests/unit/shared.spec.ts:57` |
| answers every operation as the contract describes | contract | `tests/contract/openapi.spec.ts:51` |
