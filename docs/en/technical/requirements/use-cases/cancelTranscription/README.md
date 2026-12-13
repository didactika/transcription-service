---
id: UC-006
name: cancelTranscription
title: Cancel a transcription
actor: Requester, Ordering service
package: Requests
status: draft
origin: code
sourceOfTruth: code
requirement: RF-008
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
| Package | Requests |
| Goal | Stop a request and erase what it produced. |
| Type | Primary, essential |
| Level | User goal |
| Requirement | RF-008 |
| Domain entities | Request, Window, Transcript, Job |

## Context

A requester no longer needs a text, or an ordering service withdraws its order. The cancellation stops the work that has not started and erases what the request left, including a result already stored.

## Preconditions

- Over HTTP, the requester holds `transcriptions:write` and may see the request.
- On the bus, the order `cancel_transcription` carries `request.uuid`.

## Postconditions

- Success: The request is `canceled`, its windows and result are erased, the release of its audio is queued and `transcription_canceled` is published.
- Failure: A request already canceled stays as it is.

## Main flow

| Step | Actor | System |
| --- | --- | --- |
| 1 | Sends `DELETE /v1/transcriptions/{uuid}`, or the order `cancel_transcription`. | Moves the request to `canceled` if it was not, with its history. |
| 2 |  | Erases the windows and the result, forgets the address and queues the release of the audio, in the same transaction. |
| 3 | Receives `202` with the request, or the event `transcription_canceled`. | Jobs still queued for the request find it canceled and do nothing. |

## Alternative flows

| ID | Starts at step | Condition | Behaviour | Ends |
| --- | --- | --- | --- | --- |
| A1 | 1 | The request is already canceled. | Answers with the request as it is. | End |
| A2 | 1 | `cancel_transcription` arrives before its `transcribe_media`. | Stores the request as canceled; the order, when it arrives, creates no work. | End |

## Business rules

| ID | Rule |
| --- | --- |
| RN-009 | A cancellation that arrives before its request leaves the request canceled, and the request creates no work when it arrives. |
| RN-014 | Canceling a completed request erases its result. |

## Specification

Behaviour source of truth: [specification.puml](./specification.puml)

![Specification](./specification.svg)
