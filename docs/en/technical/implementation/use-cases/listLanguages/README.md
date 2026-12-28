---
id: UC-007
name: listLanguages
title: List the languages
status: draft
origin: code
sourceOfTruth: code
---

# UC-007 List the languages — implementation

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | [Requirements](../../../requirements/use-cases/listLanguages/README.md) | [Analysis](../../../analysis/use-cases/listLanguages/README.md) | [Design](../../../design/use-cases/listLanguages/README.md) | **Implementation** | [Tests](../../../implementation/use-cases/listLanguages/README.md#tests) |

Design: [README](../../../design/use-cases/listLanguages/README.md)

## Code

| Element | Kind | Location | Verified |
| --- | --- | --- | --- |
| `EngineInfoController.languages` | controller | `src/modules/requests/engine-info.controller.ts:25` | yes |
| `EngineInfoController.read` | controller | `src/modules/requests/engine-info.controller.ts:49` | yes |
| `EngineClient.capacity` | client | `src/modules/engine/engine.client.ts:186` | yes |
| Capacity route of the engine (`_capacity`) | engine | `engine/speech_engine/server.py:134` | yes |
| `Catalogue.shares` | engine | `engine/speech_engine/catalogue.py:320` | yes |

## Tests

| Test | Covers | Location |
| --- | --- | --- |
| tells the languages it transcribes and the capacity of the engine | S1, main flow | `tests/integration/transcriptions.spec.ts:675` |
| each model answers for the languages it transcribes here | S2, step 2 | `engine/tests/test_catalogue.py:114` |
| languages can be sent to another model | S3, RN-016 | `engine/tests/test_catalogue.py:44` |
| the guard of the API routes: `401` and `429`, shown with the list of requests | E1 | `tests/integration/rate-limits.spec.ts:51` |
| No automated test of the list with the engine away | E2 | — |
