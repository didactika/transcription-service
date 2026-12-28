---
id: UC-007
name: listLanguages
title: List the languages
actor: Requester
package: Catalogue
status: draft
origin: code
sourceOfTruth: code
entryPoints: GET /v1/languages
requirement: RF-009
includes: 
extends: 
---

# UC-007 List the languages

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | **Requirements** | [Analysis](../../../analysis/use-cases/listLanguages/README.md) | [Design](../../../design/use-cases/listLanguages/README.md) | [Implementation](../../../implementation/use-cases/listLanguages/README.md) | [Tests](../../../implementation/use-cases/listLanguages/README.md#tests) |

## Use-case information

| Field | Value |
| --- | --- |
| Actor | Requester |
| Secondary actors | None: the engine is part of the system. |
| Package | Catalogue |
| Goal | Know which languages the service transcribes before asking. |
| Type | Primary, supporting |
| Level | User goal |
| Trigger | `GET /v1/languages` |
| Requirement | RF-009 |
| Domain entities | Model |

## Context

The languages depend on the models the operator configured. A requester reads them to know whether a medium can be transcribed, and with which model. The list is read from the engine on every call, so it always matches the models the engine runs.

## Stakeholders and interests

| Stakeholder | Interest |
| --- | --- |
| Requester | To know before asking whether a language will be transcribed, and by which model. |
| Operator | The list follows the models configured, with nothing to keep in step by hand. |

## Preconditions

- The requester holds `transcriptions:read` and is within the rate limits.

## Postconditions

- Success: The requester has the list of language codes, in alphabetical order, each with the model that transcribes it.
- Failure: The engine does not answer and the service says so.

## Main flow

| Step | Actor | System |
| --- | --- | --- |
| 1 | Sends `GET /v1/languages`. | Identifies the credential and checks `transcriptions:read`. |
| 2 |  | Asks the engine for its capacity, which lists the models picked with the languages each transcribes in this engine; the call is not logged. |
| 3 |  | Keeps one model per language and sorts the languages. |
| 4 | Receives `200` with `items`, each with `language` and `model`. |  |

## Alternative flows

None.

## Exception flows

| ID | Starts at step | Condition | Behaviour | Ends |
| --- | --- | --- | --- | --- |
| E1 | 1 | No valid credential, no `transcriptions:read`, or past the rate limit. | Answers `401`, `403` or `429`. | End |
| E2 | 2 | The engine does not answer, or answers with an error. | Answers `503 engine_unavailable`. | End |

## Business rules

| ID | Rule |
| --- | --- |
| RN-016 | The models come from configuration: `ENGINE_MODEL`, `ENGINE_LANGUAGE_MODEL`, `ENGINE_LANGUAGE_ROUTES` and `MODELS_FILE`; a routed language is listed with its own model. |

## Special requirements

| ID | How it constrains this use case |
| --- | --- |
| RNF-005 | The route needs `transcriptions:read`. |
| RNF-004 | The engine is reached only by the control plane, with its token. |

## Extension points

None.

## Scenarios

| ID | Path | Expected outcome | Covered by |
| --- | --- | --- | --- |
| S1 | Main flow | The languages of the engine, each with its model | `tests/integration/transcriptions.spec.ts:675` |
| S2 | Step 2 | Each model answers for the languages it transcribes in this engine | `engine/tests/test_catalogue.py:114` |
| S3 | Step 2, routes | A language sent to another model | `engine/tests/test_catalogue.py:44` |
| S4 | E2 | `503 engine_unavailable` | not covered |

## Specification

Behaviour source of truth: [specification.puml](./specification.puml)

![Specification](./specification.svg)
