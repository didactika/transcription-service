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
| Goal | Stop a request that is still being worked on. |
| Type | Primary, essential |
| Level | User goal |
| Requirement | RF-008 |
| Domain entities | Request, Window, Job |

## Context

A requester no longer needs a text, or an ordering service withdraws its order. The cancellation stops the work of a request still being worked on and forgets what it left. A request that already ended keeps its status and its result.

## Preconditions

- Over HTTP, the requester holds `transcriptions:write` and asked for the request itself.
- On the bus, the order `cancel_transcription` carries `request.uuid`.

## Postconditions

- Success: The request is `canceled`; its jobs not started are skipped, its windows and the address of its medium are forgotten, its calls to the engine are closed, the release of its audio is queued and `transcription_canceled` is published.
- Failure: A request that already ended (completed, rejected, failed or canceled) stays as it is, with its result, and nothing is published.

## Main flow

| Step | Actor | System |
| --- | --- | --- |
| 1 | Sends `DELETE /v1/transcriptions/{uuid}`, or the order `cancel_transcription`. | Moves the request to `canceled` if it is still being worked on, with its history. |
| 2 |  | Skips its queued jobs, forgets the windows and the address, closes its calls to the engine and queues the release of the audio, in the same transaction. |
| 3 | Receives `202` with the request, or the event `transcription_canceled`. | A job of the request that is running finds it canceled when it saves, and its work is discarded. |

## Alternative flows

| ID | Starts at step | Condition | Behaviour | Ends |
| --- | --- | --- | --- | --- |
| A1 | 1 | The request already ended: completed, rejected, failed or canceled. | Answers `202` with the request as it is, its result kept, and publishes nothing. | End |
| A2 | 1 | `cancel_transcription` arrives before its `transcribe_media`. | Stores the request as canceled (`canceled_before_arrival`); the order, when it arrives, creates no work. | End |
| A3 | 1 | `cancel_transcription` names a request past its retention. | Does nothing. | End |
| A4 | 1 | Over HTTP, the request belongs to another requester, also when the caller holds `transcriptions:read_all`. | Answers `404` and changes nothing. | End |

## Business rules

| ID | Rule |
| --- | --- |
| RN-009 | A cancellation that arrives before its request leaves the request canceled, and the request creates no work when it arrives. |
| RN-014 | A cancellation applies only to a request still being worked on; a request that ended keeps its status and its result, and nothing is published. |

## Specification

Behaviour source of truth: [specification.puml](./specification.puml)

![Specification](./specification.svg)
