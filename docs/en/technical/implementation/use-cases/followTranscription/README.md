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
| `TranscriptionsController.get` | controller | `src/modules/requests/transcriptions.controller.ts:77` | yes |
| `TranscriptionsController.list` | controller | `src/modules/requests/transcriptions.controller.ts:64` | yes |
| `RequestsService.get` | service | `src/modules/requests/requests.service.ts:182` | yes |
| `RequestsService.list` | service | `src/modules/requests/requests.service.ts:198` | yes |
| `RequestsService.visible` | service | `src/modules/requests/requests.service.ts:338` | yes |
| `TranscriptionListQuerySchema` | schema | `src/modules/requests/request.schemas.ts:126` | yes |
| `TranscriptionCursorSchema` | schema | `src/modules/requests/request.schemas.ts:132` | yes |
| `PageQuerySchema` | schema | `src/shared/http/page-query.schema.ts:13` | yes |
| `RequestViews.transcription` | view | `src/modules/requests/request.views.ts:16` | yes |

## Tests

| Test | Covers | Location |
| --- | --- | --- |
| tells at every step what the request is doing and what it waits for | S1, main flow | `tests/integration/request-lifecycle.spec.ts:59` |
| lists by status and by reference, page by page, and shows each requester only its own | S2, E4, E5, RN-007, A2 | `tests/integration/transcriptions.spec.ts:607` |
| counts a list walked by cursor once, on its first page | S3, step 5 | `tests/integration/request-lifecycle.spec.ts:272` |
| writes and reads cursors and refuses foreign ones | S4, E6 | `tests/unit/shared.spec.ts:58` |
| lets transcriptions:read_all read the transcriptions of others, never cancel them nor take their request.uuid | S5, A1 | `tests/integration/api-edges.spec.ts:117` |
| writes a page by number with its summary and every link, keeping the filters | S6 | `tests/unit/hal-pages.spec.ts:9` |
| writes a page by cursor with the next cursor and only self and next | S6 | `tests/unit/hal-pages.spec.ts:29` |
| answers every operation as the contract describes | S7 | `tests/contract/openapi.spec.ts:51` |
| the guard of the API routes: `401` and `429` | E1, E2 | `tests/integration/rate-limits.spec.ts:51` |
| No automated test of a `uuid` that is not one | E3 | — |
