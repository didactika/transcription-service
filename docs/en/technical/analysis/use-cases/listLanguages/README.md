---
id: UC-007
name: listLanguages
title: List the languages
status: draft
origin: code
sourceOfTruth: code
---

# UC-007 List the languages — analysis realization

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | [Requirements](../../../requirements/use-cases/listLanguages/README.md) | **Analysis** | [Design](../../../design/use-cases/listLanguages/README.md) | [Implementation](../../../implementation/use-cases/listLanguages/README.md) | [Tests](../../../implementation/use-cases/listLanguages/README.md#tests) |

Requirements: [README](../../../requirements/use-cases/listLanguages/README.md)

## Participating classes

| Class | Stereotype | Responsibility |
| --- | --- | --- |
| Requester | actor | Asks for the languages. |
| Languages API | boundary | Checks the credential and the scope; answers the list. |
| ModelController | control | Calls the engine and tells when it does not answer. |
| Speech engine | boundary | Knows its models and the languages each transcribes here. |
| Model | entity | A model of the catalogue and its languages. |

## Collaboration

![Collaboration](./collaboration.svg)

## Paths

| Path of the specification | Messages |
| --- | --- |
| Main flow | 1 to 5 |
| E1: credential, scope, rate | 1 refused |
| E2: engine away | 3 fails; 5 answers `503 engine_unavailable` |

## Notes

The list is read from the engine on every call, so it always matches the models the engine runs.
