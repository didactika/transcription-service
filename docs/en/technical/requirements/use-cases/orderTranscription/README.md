---
id: UC-002
name: orderTranscription
title: Order a transcription on the bus
actor: Ordering service
package: Messaging
status: draft
origin: code
sourceOfTruth: code
requirement: RF-006, RF-007
includes: transcribeMedium
extends: 
---

# UC-002 Order a transcription on the bus

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | **Requirements** | [Analysis](../../../analysis/use-cases/orderTranscription/README.md) | [Design](../../../design/use-cases/orderTranscription/README.md) | [Implementation](../../../implementation/use-cases/orderTranscription/README.md) | [Tests](../../../implementation/use-cases/orderTranscription/README.md#tests) |

## Use-case information

| Field | Value |
| --- | --- |
| Actor | Ordering service |
| Package | Messaging |
| Goal | Ask for a transcription with a message and receive what happens as events. |
| Type | Primary, essential |
| Level | User goal |
| Requirement | RF-006, RF-007 |
| Domain entities | Request, Message, Transcript |

## Context

Another service works on the message bus, not over HTTP. It sends the order `transcribe_media` and waits for the events. The result travels in the event `transcription_completed`, cut into ordered parts when it does not fit in one message.

## Preconditions

- The service runs the `subscriber` and the `publisher`, with `EVENTS_ENABLED=true`.
- The order carries `uuid`, `fired_at` and `request.uuid`.
- When the service checks signatures or requires encryption, the order is signed by a trusted key and `media.url` comes sealed.

## Postconditions

- Success: The request is stored once and every change of it is announced by an event saved with the change.
- Failure: An order that cannot be read is acknowledged and logged, never retried; an address that may not be read rejects the request with `transcription_failed`; an order that cannot be applied after `WORKER_MAX_ATTEMPTS` fails its request with `retries_exhausted`.

## Main flow

| Step | Actor | System |
| --- | --- | --- |
| 1 | Publishes `transcribe_media` with the request, the medium and the options. | Records the order in the inbox, so that a repeated delivery does nothing. |
| 2 |  | Checks the signature and opens a sealed `media.url`, as `EVENT_SIGNATURE_CHECK` and `EVENT_ENCRYPTION_CHECK` say. |
| 3 |  | The `worker` applies the recorded orders in batches, kind by kind inside savepoints: it stores the request and queues its plan, as in [Ask for a transcription](../requestTranscription/README.md). |
| 4 |  | Continues with [Transcribe a medium](../transcribeMedium/README.md); each change saves its event in the outbox in the same transaction. |
| 5 | Receives `transcription_started`, `language_detected` and `transcription_completed` in one or more parts. | The `publisher` sends the saved events with their routing key, signed when a signing key is set. |

## Alternative flows

| ID | Starts at step | Condition | Behaviour | Ends |
| --- | --- | --- | --- | --- |
| A1 | 1 | The order does not follow its schema, its signature is missing or wrong, or it was seen before. | Acknowledges it and logs why; nothing changes. | End |
| A2 | 3 | The address may not be read. | Stores the request as rejected and publishes `transcription_failed` with `side: requester`. | End |
| A3 | 4 | The transcription is rejected, fails or is canceled. | Publishes `transcription_failed` or `transcription_canceled`. | End |
| A4 | 3 | The `request.uuid` belonged to a request past its retention. | Creates nothing. | End |
| A5 | 3 | Applying the order fails. | Applies the others of its batch and tries it again on its own; out of attempts, fails its request with `retries_exhausted` and raises `notification_generated`. | Step 3 or End |

## Business rules

| ID | Rule |
| --- | --- |
| RN-001 | A repeated `request.uuid` creates no new work, also while the tombstone of its request is kept. |
| RN-010 | Every event names its request by `uuid` and `reference` and nothing else; a result too large for `EVENT_MAX_BYTES` travels in ordered parts, each with the fingerprint of the whole. |
| RN-011 | An event is published if and only if its change was saved. |
| RN-013 | With signature checks on, an unsigned, altered or foreign order is rejected; with encryption required, `media.url` in clear is rejected. |

## Specification

Behaviour source of truth: [specification.puml](./specification.puml)

![Specification](./specification.svg)
