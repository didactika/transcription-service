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
| `TranscriptionsController.result` | controller | `src/modules/requests/transcriptions.controller.ts:79` | yes |
| `RequestsService.result` | service | `src/modules/requests/requests.service.ts:197` | yes |
| `ResultQuerySchema` | schema | `src/modules/requests/request.schemas.ts:63` | yes |
| `SubtitleFormats` | formats | `src/modules/assembly/subtitle-formats.ts` | yes |

## Tests

| Test | Covers | Location |
| --- | --- | --- |
| gives the result as WebVTT, SubRip, text and JSON with the words when they were asked for | main flow | `tests/integration/transcriptions.spec.ts:90` |
| answers 409 for a result not ready yet and 410 for one past its retention | A1, A2, RN-008 | `tests/integration/transcriptions.spec.ts:278` |
| writes WebVTT with escaped text and language spans | main flow | `tests/unit/domain.spec.ts:64` |
| writes SubRip and plain text | main flow | `tests/unit/domain.spec.ts:68` |
