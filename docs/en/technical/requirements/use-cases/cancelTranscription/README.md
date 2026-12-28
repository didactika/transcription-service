---
id: UC-006
name: cancelTranscription
title: Cancel a transcription
actor: Requester, OrderingService
package: Requests
status: draft
origin: code
sourceOfTruth: code
entryPoints: DELETE /v1/transcriptions/:uuid, {namespace}.cancel_transcription
requirement: RF-008, RF-006
includes: 
extends: 
---

# UC-006 Cancel a transcription

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | **Requirements** | [Analysis](../../../analysis/use-cases/cancelTranscription/README.md) | [Design](../../../design/use-cases/cancelTranscription/README.md) | [Implementation](../../../implementation/use-cases/cancelTranscription/README.md) | [Tests](../../../implementation/use-cases/cancelTranscription/README.md#tests) |

## Use-case information

| Field | Value |
| --- | --- |
| Actor | Requester, Ordering service |
| Secondary actors | None: the engine is told only through the release of the medium. |
| Package | Requests |
| Goal | Stop a request that is still being worked on. |
| Type | Primary, essential |
| Level | User goal |
| Trigger | `DELETE /v1/transcriptions/{uuid}`, or the order `<EVENT_NAMESPACE>.cancel_transcription` |
| Requirement | RF-008, RF-006 |
| Domain entities | Request, Window, Job, Medium, Message |

## Context

A requester no longer needs a text, or an ordering service withdraws its order. The cancellation stops the work of a request still being worked on and forgets what it left. A request that already ended keeps its status and its result: whoever wants another one asks again. On the bus a cancellation may even arrive before its order, and the order then creates no work.

## Stakeholders and interests

| Stakeholder | Interest |
| --- | --- |
| Requester, Ordering service | The work stops at once and costs nothing more; a result already made is never lost by a late cancellation; one event says it was canceled. |
| Other requesters | Nobody else can cancel their requests, not even with `transcriptions:read_all`. |
| Operator | No job, engine call or cached audio is left behind by a canceled request. |

## Preconditions

- Over HTTP, the requester holds `transcriptions:write` and asked for the request itself.
- On the bus, the order `cancel_transcription` carries `uuid`, `fired_at` and `request.uuid`, and passes the checks of [Order a transcription](../orderTranscription/README.md) (steps 1 to 5).

## Postconditions

- Success: The request is `canceled`, with the step `canceled` in its history; its jobs not started are skipped (`request_canceled`), its windows and the address of its medium are forgotten, its calls to the engine still open are closed as `failed`, the release of its audio is queued and `transcription_canceled` is published, all in one transaction.
- Failure: A request that already ended (completed, rejected, failed or canceled) stays as it is, with its result, and nothing is published.
- Minimal guarantee: a cancellation and the end of the work never both win; a job that runs while the request is canceled changes nothing.

## Main flow

| Step | Actor | System |
| --- | --- | --- |
| 1 | Sends `DELETE /v1/transcriptions/{uuid}`. | Identifies the credential, checks `transcriptions:write` and that `uuid` is a uuid. |
| 2 |  | Finds the request and checks that the caller asked for it. |
| 3 |  | Moves the request to `canceled` only if it is still being worked on, in one statement that writes the step in its history and forgets its address. |
| 4 |  | In the same transaction closes the calls of the request still open, deletes its windows, skips its queued plan, windows and assembly, queues `MEDIA_RELEASE` for its medium and saves `transcription_canceled`. |
| 5 |  | Records `cancel_transcription` in the audit log. |
| 6 | Receives `202` with the request. | A job of the request that is running finds it canceled when it saves, changes nothing and is skipped; a medium it prepared meanwhile is released. |

## Alternative flows

| ID | Starts at step | Condition | Behaviour | Ends |
| --- | --- | --- | --- | --- |
| A1 | 1 | The ordering service publishes `cancel_transcription`. | The worker applies it with the other cancellations of its batch, before the media and the new requests of that batch, and runs steps 3 and 4 for each one; nothing is answered but the event. | Step 6 |
| A2 | 3 | The request already ended: completed, rejected, failed or canceled. | Leaves it as it is, with its result, and publishes nothing; over HTTP answers `202` with the request as it is. | End |
| A3 | A1 | `cancel_transcription` arrives before its `transcribe_media`. | Stores the request `canceled` (`canceled_before_arrival`) and publishes `transcription_canceled`; the order, when it arrives, finds the `request.uuid` known and creates no work. | End |
| A4 | A1 | `cancel_transcription` names a request past its retention. | Does nothing. | End |
| A5 | 1 | The same request is canceled several times at once. | One cancellation wins; the others find it ended and change nothing. | End |

## Exception flows

| ID | Starts at step | Condition | Behaviour | Ends |
| --- | --- | --- | --- | --- |
| E1 | 1 | No valid credential, no `transcriptions:write`, or past the rate limit. | Answers `401`, `403` or `429`. | End |
| E2 | 1 | `uuid` is not a uuid. | Answers `400`. | End |
| E3 | 2 | The request does not exist, or belongs to another requester, also when the caller holds `transcriptions:read_all`. | Answers `404 not_found` and changes nothing. | End |
| E4 | A1 | The order does not follow its schema or its signature does not hold. | Acknowledged and logged; nothing changes ([Order a transcription](../orderTranscription/README.md), E1 and E2). | End |

## Business rules

| ID | Rule |
| --- | --- |
| RN-009 | A cancellation that arrives before its request leaves the request canceled, with `transcription_canceled`, and the request creates no work when it arrives; one for a request past its retention does nothing. |
| RN-014 | A cancellation applies only to a request still being worked on; a request that ended keeps its status and its result, and nothing is published. |
| RN-017 | Only the ledger changes the status, and only from the status it read. |

## Special requirements

| ID | How it constrains this use case |
| --- | --- |
| RNF-002 | The status change, the closing of the work and the event are one transaction. |
| RNF-005 | Over HTTP the route needs `transcriptions:write` and the request of the caller. |
| RNF-007 | The address of the medium is forgotten and its audio released. |

## Extension points

None. A cancellation may arrive at any step of [Transcribe a medium](../transcribeMedium/README.md) while the request is worked on; that use case lists it among its extension points.

## Scenarios

| ID | Path | Expected outcome | Covered by |
| --- | --- | --- | --- |
| S1 | Main flow | Request canceled, what is left erased, windows not started skipped | `tests/integration/transcriptions.spec.ts:542` |
| S2 | A2 | A completed request kept with its result and without `transcription_canceled` | `tests/integration/transcriptions.spec.ts:566` |
| S3 | A2, canceled again | No result, and still canceled when asked to cancel again | `tests/integration/api-edges.spec.ts:132` |
| S4 | A1 and A3 | Canceled whichever order arrives first | `tests/integration/orders.spec.ts:124` |
| S5 | A1 in a batch | Cancellations applied first in the pass of the worker | `tests/integration/transcriptions.spec.ts:251` |
| S6 | A4 | A tombstone keeps a `request.uuid` from transcribing again | `tests/integration/request-lifecycle.spec.ts:154` |
| S7 | A5 | Canceled once when canceled several times at once | `tests/integration/api-edges.spec.ts:109` |
| S8 | E3 | `transcriptions:read_all` never cancels the requests of others | `tests/integration/api-edges.spec.ts:117` |
| S9 | Step 6 | A medium prepared or read again for a request canceled meanwhile is released | `tests/integration/request-lifecycle.spec.ts:91`, `tests/integration/request-lifecycle.spec.ts:107` |

## Specification

Behaviour source of truth: [specification.puml](./specification.puml)

![Specification](./specification.svg)
