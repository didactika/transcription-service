---
id: UC-004
name: followTranscription
title: Follow transcriptions
actor: Requester
package: Requests
status: draft
origin: code
sourceOfTruth: code
requirement: RF-004
includes: 
extends: 
---

# UC-004 Follow transcriptions

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | **Requirements** | [Analysis](../../../analysis/use-cases/followTranscription/README.md) | [Design](../../../design/use-cases/followTranscription/README.md) | [Implementation](../../../implementation/use-cases/followTranscription/README.md) | [Tests](../../../implementation/use-cases/followTranscription/README.md#tests) |

## Use-case information

| Field | Value |
| --- | --- |
| Actor | Requester |
| Package | Requests |
| Goal | Know where a request is and find one's own requests. |
| Type | Primary, essential |
| Level | User goal |
| Requirement | RF-004 |
| Domain entities | Request |

## Context

A requester that does not listen to the bus reads the status of a request, its history and its languages, or lists its requests to find one by its `reference`.

## Preconditions

- The requester holds the scope `transcriptions:read`.

## Postconditions

- Success: The requester sees the request or the page of requests asked for.
- Failure: A request of another requester answers `404`, as if it did not exist.

## Main flow

| Step | Actor | System |
| --- | --- | --- |
| 1 | Sends `GET /v1/transcriptions/{uuid}`. | Finds the request among those the requester may see. |
| 2 |  | Answers with the status, its stage and what it waits for, the history, the languages, the progress of the windows and the failure, if any, with its side. |
| 3 | Sends `GET /v1/transcriptions` with `status`, `reference`, `page` or `cursor`. | Answers with the newest requests first, one page in HAL with its links, and the cursor of the next when read by cursor. |

## Alternative flows

| ID | Starts at step | Condition | Behaviour | Ends |
| --- | --- | --- | --- | --- |
| A1 | 1 | The request does not exist or belongs to another requester. | Answers `404`. | End |
| A2 | 3 | The cursor was not written by the service. | Answers `400`. | End |

## Business rules

| ID | Rule |
| --- | --- |
| RN-007 | A requester sees only its own requests, unless it holds `transcriptions:read_all`. Any other request answers `404`. |

## Specification

Behaviour source of truth: [specification.puml](./specification.puml)

![Specification](./specification.svg)
