---
id: UC-007
name: listLanguages
title: List the languages
actor: Requester
package: Catalogue
status: draft
origin: code
sourceOfTruth: code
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
| Package | Catalogue |
| Goal | Know which languages the service transcribes before asking. |
| Type | Primary, supporting |
| Level | User goal |
| Requirement | RF-009 |
| Domain entities | Model |

## Context

The languages depend on the models the operator configured. A requester reads them to know whether a medium can be transcribed, and with which model.

## Preconditions

- The requester holds `transcriptions:read`.

## Postconditions

- Success: The requester has the list of language codes and the model of each.
- Failure: The engine does not answer and the service says so.

## Main flow

| Step | Actor | System |
| --- | --- | --- |
| 1 | Sends `GET /v1/languages`. | Asks the engine for its capacity and the languages of its models. |
| 2 | Receives the list. |  |

## Alternative flows

| ID | Starts at step | Condition | Behaviour | Ends |
| --- | --- | --- | --- | --- |
| A1 | 1 | The engine does not answer. | Answers `503 engine_unavailable`. | End |

## Business rules

| ID | Rule |
| --- | --- |
| RN-016 | The models come from configuration: `ENGINE_MODEL`, `ENGINE_LANGUAGE_MODEL` and `ENGINE_LANGUAGE_ROUTES`. |

## Specification

Behaviour source of truth: [specification.puml](./specification.puml)

![Specification](./specification.svg)
