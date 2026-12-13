---
id: UC-005
name: readResult
title: Read a result
actor: Requester
package: Requests
status: draft
origin: code
sourceOfTruth: code
requirement: RF-005
includes: 
extends: 
---

# UC-005 Read a result

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | **Requirements** | [Analysis](../../../analysis/use-cases/readResult/README.md) | [Design](../../../design/use-cases/readResult/README.md) | [Implementation](../../../implementation/use-cases/readResult/README.md) | [Tests](../../../implementation/use-cases/readResult/README.md#tests) |

## Use-case information

| Field | Value |
| --- | --- |
| Actor | Requester |
| Package | Requests |
| Goal | Get the text of a completed request in the format needed. |
| Type | Primary, essential |
| Level | User goal |
| Requirement | RF-005 |
| Domain entities | Transcript, Segment |

## Context

Once a request is completed, its result can be read as JSON with segments and, when asked for, words; as WebVTT or SubRip subtitles; or as plain text.

## Preconditions

- The requester holds the scope `transcriptions:read` and may see the request.
- The request is `completed`.

## Postconditions

- Success: The requester has the result in the format asked for.
- Failure: The answer says that the result is not ready or that it is no longer kept.

## Main flow

| Step | Actor | System |
| --- | --- | --- |
| 1 | Sends `GET /v1/transcriptions/{uuid}/result` with `format` and `words`. | Checks that the request is visible and completed. |
| 2 |  | Reads the result and writes it in the format asked for; WebVTT marks the segments in another language. |
| 3 | Receives the result with its content type. |  |

## Alternative flows

| ID | Starts at step | Condition | Behaviour | Ends |
| --- | --- | --- | --- | --- |
| A1 | 1 | The request is not completed. | Answers `409 result_not_ready`. | End |
| A2 | 1 | The result passed `RESULT_RETENTION_HOURS`. | Answers `410 result_expired`. | End |

## Business rules

| ID | Rule |
| --- | --- |
| RN-008 | A result exists from completion until `RESULT_RETENTION_HOURS` after it. |

## Specification

Behaviour source of truth: [specification.puml](./specification.puml)

![Specification](./specification.svg)
