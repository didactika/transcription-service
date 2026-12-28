---
id: UC-005
name: readResult
title: Read a result
status: draft
origin: code
sourceOfTruth: code
---

# UC-005 Read a result — implementation

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | [Requirements](../../../requirements/use-cases/readResult/README.md) | [Analysis](../../../analysis/use-cases/readResult/README.md) | [Design](../../../design/use-cases/readResult/README.md) | **Implementation** | [Tests](../../../implementation/use-cases/readResult/README.md#tests) |

Design: [README](../../../design/use-cases/readResult/README.md)

## Code

| Element | Kind | Location | Verified |
| --- | --- | --- | --- |
| `TranscriptionsController.result` | controller | `src/modules/requests/transcriptions.controller.ts:91` | yes |
| `ResultQuerySchema` | schema | `src/modules/requests/request.schemas.ts:139` | yes |
| `RequestsService.result` | service | `src/modules/requests/requests.service.ts:239` | yes |
| `RequestViews.result` (gives `review`) | view | `src/modules/requests/request.views.ts:59` | yes |
| `SubtitleFormats` | formats | `src/modules/assembly/subtitle-formats.ts:6` | yes |
| `TranscriptParts.canonical` | formats | `src/modules/assembly/transcript-parts.ts:23` | yes |

## Tests

| Test | Covers | Location |
| --- | --- | --- |
| gives the result as WebVTT, SubRip, text and JSON with the words when they were asked for | S1, main flow, A1, A2 | `tests/integration/transcriptions.spec.ts:99` |
| keeps the stretches the engine left out for review and gives them in the result and in the event | S2, A3, RN-022 | `tests/integration/transcriptions.spec.ts:159` |
| gives an empty review when nothing was left out, also from an engine that does not report it | S3, A3 | `tests/integration/transcriptions.spec.ts:185` |
| answers 409 for a result not ready yet and 410 for one past its retention | S4, E4, E5, RN-008 | `tests/integration/transcriptions.spec.ts:637` |
| gives no result for a canceled transcription, and keeps it canceled when asked to cancel again | S5, E4 | `tests/integration/api-edges.spec.ts:132` |
| writes WebVTT with escaped text and language spans | S6, A1 | `tests/unit/domain.spec.ts:64` |
| writes SubRip and plain text | S7, A2 | `tests/unit/domain.spec.ts:68` |
| cuts a result too large for one event into ordered parts that join back into the whole | S8 | `tests/integration/transcriptions.spec.ts:650` |
| shows each requester only its own, with the lookup the result uses | E3 | `tests/integration/transcriptions.spec.ts:607` |
| the guard of the API routes: `401` and `429` | E1 | `tests/integration/rate-limits.spec.ts:51` |
| No automated test of `words=true` without word timestamps, of `read_all` on the result, nor of a query that is not valid | A4, A5, E2 | — |
