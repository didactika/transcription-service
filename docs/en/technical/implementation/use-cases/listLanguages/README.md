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
| `EngineInfoController.languages` | controller | `src/modules/requests/engine-info.controller.ts:21` | yes |
| `EngineInfoController.read` | controller | `src/modules/requests/engine-info.controller.ts:41` | yes |
| `EngineClient` | client | `src/modules/engine/engine.client.ts` | yes |
| Capacity route of the engine | engine | `engine/speech_engine/server.py:50` | yes |

## Tests

| Test | Covers | Location |
| --- | --- | --- |
| tells the languages it transcribes and the capacity of the engine | main flow | `tests/integration/transcriptions.spec.ts:316` |
| each model answers for the languages it transcribes here | main flow | `engine/tests/test_catalogue.py:97` |
