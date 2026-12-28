---
id: UC-004
name: followTranscription
title: Follow transcriptions
actor: Requester
package: Requests
status: draft
origin: code
sourceOfTruth: code
entryPoints: GET /v1/transcriptions, GET /v1/transcriptions/:uuid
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
| Secondary actors | None. |
| Package | Requests |
| Goal | Know where a request is and find one's own requests. |
| Type | Primary, essential |
| Level | User goal |
| Trigger | `GET /v1/transcriptions/{uuid}` or `GET /v1/transcriptions` |
| Requirement | RF-004 |
| Domain entities | Request |

## Context

A requester that does not listen to the bus reads the status of a request, what it is doing or waiting for, its history and its languages, or lists its requests to find one by its `reference`. The list is read page by page, by number or by cursor; by cursor it is counted once, so a long list costs the same on every page.

## Stakeholders and interests

| Stakeholder | Interest |
| --- | --- |
| Requester | To see at every step what its request does, what it waits for and why it ended, and to find its requests by `reference`. |
| Other requesters | Their requests stay invisible: another request answers `404`, as if it did not exist. |
| Operator, with `transcriptions:read_all` | To read every request, to help a requester. |

## Preconditions

- The requester holds the scope `transcriptions:read` and is within the rate limits.

## Postconditions

- Success: The requester sees the request or the page of requests asked for. Nothing changes.
- Failure: A request of another requester answers `404`; a query that is not valid answers `400`.

## Main flow

| Step | Actor | System |
| --- | --- | --- |
| 1 | Sends `GET /v1/transcriptions/{uuid}`. | Identifies the credential, checks `transcriptions:read` and that `uuid` is a uuid. |
| 2 |  | Finds the request among those the requester may see. |
| 3 | Receives `200` with the request. | Answers the status, `stage`, `waiting_for`, the host and the questions of the medium (`media.requests`, `media.attempt`), the options, the languages, the windows (`total`, `done`, `running`), the history with its reasons, the times and the failure with its `side`, if any. |
| 4 | Sends `GET /v1/transcriptions` with `status`, `reference`, `limit` and `page`. | Validates the query and answers the newest requests first, one page in HAL with `data`, `pagination` and `_links`. |
| 5 | Sends the same query with `cursor` set to the `nextCursor` of a page. | Reads the next page after the position of the cursor, without counting the list again, and answers it with the next cursor while there is more. |

## Alternative flows

| ID | Starts at step | Condition | Behaviour | Ends |
| --- | --- | --- | --- | --- |
| A1 | 2 | The requester holds `transcriptions:read_all`. | Finds the request whoever asked for it; the list shows every request. | Step 3 |
| A2 | 4 | No page and no cursor. | Answers the first page, of `limit` requests (50 by default, at most 200). | Step 4 |

## Exception flows

| ID | Starts at step | Condition | Behaviour | Ends |
| --- | --- | --- | --- | --- |
| E1 | 1, 4 | No valid credential, or no `transcriptions:read`. | Answers `401 unauthorized` or `403 insufficient_scope`. | End |
| E2 | 1, 4 | Past the rate limit. | Answers `429 rate_limited`. | End |
| E3 | 1 | `uuid` is not a uuid. | Answers `400`. | End |
| E4 | 2 | The request does not exist or belongs to another requester. | Answers `404 not_found`. | End |
| E5 | 4 | An unknown filter, a status that does not exist, `page` or `limit` not written in decimal digits, both `page` and `cursor`. | Answers `400 invalid_request`. | End |
| E6 | 5 | The cursor was not written by the service, or was altered. | Answers `400 invalid_request`. | End |

## Business rules

| ID | Rule |
| --- | --- |
| RN-007 | A requester sees only its own requests, unless it holds `transcriptions:read_all`. Any other request answers `404`. |
| RN-017 | Only the ledger changes the status, with its step in the history, so what is read is always consistent. |
| RN-018 | `failure.side` tells a rejected request (`requester`) from a failed one (`service`). |

## Special requirements

| ID | How it constrains this use case |
| --- | --- |
| RNF-005 | The routes need `transcriptions:read`; requests are counted per identity. |
| RNF-007 | The view never shows the address of the medium, only its host. |
| RNF-009 | The answers follow `docs/api/openapi.yaml`; lists are HAL pages. |

## Extension points

None.

## Scenarios

| ID | Path | Expected outcome | Covered by |
| --- | --- | --- | --- |
| S1 | Steps 1 to 3 | `stage` and `waiting_for` at every step of a request | `tests/integration/request-lifecycle.spec.ts:59` |
| S2 | Steps 4 and 5, E4, E5 | Lists by status and by reference, page by page; each requester only its own; `page` and `cursor` together refused | `tests/integration/transcriptions.spec.ts:607` |
| S3 | Step 5 | A list walked by cursor counted once, on its first page | `tests/integration/request-lifecycle.spec.ts:272` |
| S4 | E6 | Cursors written and read; foreign ones refused | `tests/unit/shared.spec.ts:58` |
| S5 | A1 | `transcriptions:read_all` reads the requests of others | `tests/integration/api-edges.spec.ts:117` |
| S6 | Steps 4 and 5 | HAL pages by number and by cursor, with their links | `tests/unit/hal-pages.spec.ts:9`, `tests/unit/hal-pages.spec.ts:29` |
| S7 | All | Every operation answers as the contract describes | `tests/contract/openapi.spec.ts:51` |

## Specification

Behaviour source of truth: [specification.puml](./specification.puml)

![Specification](./specification.svg)
