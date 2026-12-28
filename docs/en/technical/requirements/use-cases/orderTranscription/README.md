---
id: UC-002
name: orderTranscription
title: Order a transcription on the bus
actor: OrderingService
package: Messaging
status: draft
origin: code
sourceOfTruth: code
entryPoints: "{namespace}.transcribe_media, {namespace}.provide_media, ORDER_INTAKE, main.subscriber, main.publisher"
requirement: RF-006, RF-007, RF-014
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
| Secondary actors | Operator, who receives `notification_generated` when an order cannot be applied. |
| Package | Messaging |
| Goal | Ask for a transcription with a message, give the address of the medium when asked, and receive what happens as events. |
| Type | Primary, essential |
| Level | User goal |
| Trigger | The order `<EVENT_NAMESPACE>.transcribe_media` on `EVENT_EXCHANGE`, read from `ORDER_QUEUE` |
| Requirement | RF-006, RF-007, RF-014 |
| Domain entities | Request, Medium, Message, Transcript, Review stretch, Job |

## Context

Another service works on the message bus, not over HTTP. It sends the order `transcribe_media` and waits for the events. It may leave out the address of the medium: the service then asks for it with `media_requested` only when the turn of the request comes, so that a short-lived read grant is still valid when the medium is read, and the ordering service answers with `provide_media`. The result travels in the event `transcription_completed`, cut into ordered parts when it does not fit in one message.

## Stakeholders and interests

| Stakeholder | Interest |
| --- | --- |
| Ordering service | Every order it sends is applied once, and every outcome, good or bad, reaches it as an event; it is asked for the address of a medium only when it will be read. |
| Operator | An order that cannot be read is logged and never loops; one that cannot be applied raises an alert; a broken bus loses nothing. |
| Other services on the bus | Events name the request by `uuid` and `reference` only, and are signed when a signing key is set. |

## Preconditions

- The service runs the `subscriber`, the `worker` and the `publisher`, with `EVENTS_ENABLED=true`.
- The order carries `uuid`, `fired_at` and `request.uuid`.
- When the service checks signatures (`EVENT_SIGNATURE_CHECK=require`) or requires encryption (`EVENT_ENCRYPTION_CHECK=require`), the order is signed by a trusted key and `media.url` comes sealed.

## Postconditions

- Success: The request is stored once and every change of it is announced by an event saved in the same transaction as the change; the result reaches the ordering service in `transcription_completed`, with the stretches left out in `transcript.review`.
- Failure: An order that cannot be read is acknowledged and logged, never retried; an address that may not be read, or a medium not given in time, rejects the request with `transcription_failed`; an order that cannot be applied after `WORKER_MAX_ATTEMPTS` fails its request with `retries_exhausted`.
- Minimal guarantee: an event is published if and only if its change was saved, and an order delivered twice does nothing twice.

## Main flow

| Step | Actor | System |
| --- | --- | --- |
| 1 | Publishes `transcribe_media` with `uuid`, `fired_at`, `request` (`uuid`, `reference`, `priority`), `media` (`url`, `content_type`, `duration_seconds`) and `options` (`languages`, `word_timestamps`, `segmentation`, `transcript_mode`, `region_max_seconds`). | The `subscriber` takes it from `ORDER_QUEUE`; the inbox records its message id. |
| 2 |  | Checks the signature and opens a sealed `media.url`, as `EVENT_SIGNATURE_CHECK` and `EVENT_ENCRYPTION_CHECK` say. |
| 3 |  | Validates the order against its schema; fields it does not know are left out, at any level, and the defaults are filled. |
| 4 |  | Records the order as an `ORDER_INTAKE` job, named by its `uuid`, with the orders that arrived with it in one statement, and acknowledges it once that is committed. |
| 5 |  | The `worker` claims a batch of up to 200 recorded orders and applies them in one transaction: cancellations, then media given, then new requests, each kind inside a savepoint. |
| 6 |  | Checks the address of each new request and stores the requests in `queued`, with one insert, and their plans, one insert per priority. |
| 7 |  | The work goes on in [Transcribe a medium](../transcribeMedium/README.md); each change of the request saves its event in the outbox in the same transaction. |
| 8 |  | The `publisher` sends the saved events to `EVENT_EXCHANGE`, each with its type as routing key, signed when `EVENT_SIGNING_KEY_FILE` is set. |
| 9 | Receives `language_detected`, `transcription_started` and `transcription_completed` in one or more ordered parts. |  |

## Alternative flows

| ID | Starts at step | Condition | Behaviour | Ends |
| --- | --- | --- | --- | --- |
| A1 | 1 | The broker delivers the same order again. | The inbox knows its message id; nothing is recorded twice. | End |
| A2 | 6 | The `request.uuid` is known already, or belonged to a request past its retention. | Creates nothing; a `request.uuid` past its retention is logged. | End |
| A3 | 6 | The order has no `media.url`. | Stores the request in `queued` without an address. When its turn comes, UC-003 moves it to `awaiting_media` and publishes `media_requested` with `attempt` 1. | A4 |
| A4 | A3 | The ordering service publishes `provide_media` with `request.uuid` and `media.url` (sealed when required). | Steps 1 to 5 run for it; the request moves to `preparing`, ahead of the plans of its priority still waiting for their turn, or, when its windows waited for a new address, its windows are woken. | Step 7 |
| A5 | A3 | `provide_media` does not come within `MEDIA_REQUEST_TIMEOUT_MS`. | Publishes `media_requested` again with the next `attempt`, up to `MEDIA_REQUEST_ATTEMPTS`. | A4 |
| A6 | A4 | Several `provide_media` for one request are applied together. | Only the newest by `fired_at` counts. | Step 7 |
| A7 | A4 | `provide_media` names a request that does not wait for its medium. | Changes nothing. | End |
| A8 | 7 | The address given stops opening the medium (`media_access_denied`). | UC-003 drops the address and publishes `media_requested` again: a request being prepared goes back to `awaiting_media`; one with windows keeps them, and they wait. | A4 |
| A9 | 9 | The result is larger than `EVENT_MAX_BYTES`. | `transcription_completed` travels in ordered parts, each with `part.index`, `part.count` and the fingerprint of the whole. | End |
| A10 | 9 | The engine left stretches out after a repetition loop. | Every part lists them in `transcript.review`; the request is still `completed`. | End |
| A11 | 7 | The ordering service cancels the request. | [Cancel a transcription](../cancelTranscription/README.md) applies; `transcription_canceled` is published. | End |
| A12 | 8 | No queue is bound to the routing key of an event. | The publisher counts it as published and does not send it again. | End |

## Exception flows

| ID | Starts at step | Condition | Behaviour | Ends |
| --- | --- | --- | --- | --- |
| E1 | 2 | With signature checks on, the order is unsigned, altered after signing, or signed by a key not trusted for its type; with encryption required, `media.url` comes in clear; a sealed field cannot be opened. | Acknowledges it, logs why and changes nothing. | End |
| E2 | 3 | The order does not follow its schema, or holds a NUL character or broken UTF-16. | Acknowledges it, logs why and changes nothing; the inbox keeps a copy with those characters replaced. | End |
| E3 | 4 | The order cannot be recorded. | The library sends it to `ORDER_RETRY_QUEUE` and, after `ORDER_MAX_ATTEMPTS`, to `ORDER_DEAD_LETTER_QUEUE`. | Step 1 or End |
| E4 | 6 | The address may not be read. | Stores the request `rejected` with `media_host_not_allowed` and publishes `transcription_failed` with `side: requester`. | End |
| E5 | 5 | Applying a kind of order fails. | Undoes only its own writes and applies its orders one by one; the one that fails is tried again later on its own job, counting the attempt, while the others are applied. | Step 5 |
| E6 | E5 | An order runs out of `WORKER_MAX_ATTEMPTS`. | Fails its request with `retries_exhausted` (or, for a request never created, publishes `transcription_failed` alone) and raises `notification_generated` (`transcription_job_failed`). | End |
| E7 | A5 | The `MEDIA_REQUEST_ATTEMPTS` questions ran out. | Rejects the request with `media_unreachable` and publishes `transcription_failed`. | End |
| E10 | 6 | The model of the engine does not write the `transcript_mode` of the order. | The request is created; the engine refuses it before reading the medium with `option_unsupported` and `transcription_failed` is published without `allowed` ([Transcribe a medium](../transcribeMedium/README.md), E7). Without `transcript_mode` the order behaves as before. | End |
| E8 | A4 | The address given may not be read. | Rejects the request waiting for it with `media_host_not_allowed` and publishes `transcription_failed`. | End |
| E9 | 7 | The transcription is rejected or fails. | Publishes `transcription_failed` with `reason_code` and `side` (see UC-003). | End |

## Business rules

| ID | Rule |
| --- | --- |
| RN-001 | A repeated `request.uuid` creates no new work, also while the tombstone of its request is kept. |
| RN-010 | Every event names its request by `uuid` and `reference` and nothing else; a result too large for `EVENT_MAX_BYTES` travels in ordered parts, each with the fingerprint of the whole. |
| RN-011 | An event is published if and only if its change was saved. |
| RN-013 | With signature checks on, an unsigned, altered or foreign order is rejected; with encryption required, `media.url` in clear is rejected. |
| RN-022 | A stretch left out never fails the request; every part of `transcription_completed` lists the stretches in `review`. |
| RN-023 | The medium of an order without `media.url` is asked for only when its turn comes, asked again in time, and the request fails when the questions run out. |
| RN-024 | Of several `provide_media` for one request applied together, the newest by `fired_at` counts. |

## Special requirements

| ID | How it constrains this use case |
| --- | --- |
| RNF-002 | An order is acknowledged only once recorded; the worker applies it in a transaction, so a crash repeats it without doing it twice. |
| RNF-006 | Signatures and sealed `media.url` are checked only when configured; events are signed only when a signing key is set. |
| RNF-007 | Events never carry the address of the medium; it is forgotten when the request closes. |
| RNF-009 | Orders and events follow `docs/api/asyncapi.yaml`, which also states the limits the service applies to orders. |

## Extension points

| Point | Use case |
| --- | --- |
| After step 6 | Includes [Transcribe a medium](../transcribeMedium/README.md) (UC-003). |
| Any step while the request is worked on | [Cancel a transcription](../cancelTranscription/README.md) (UC-006) through `cancel_transcription`. |

## Scenarios

| ID | Path | Expected outcome | Covered by |
| --- | --- | --- | --- |
| S1 | Main flow | One request and one plan however often the order arrives | `tests/integration/orders.spec.ts:105` |
| S2 | Steps 4 and 5 | Orders recorded in batches and applied in one pass, cancellations first | `tests/integration/transcriptions.spec.ts:251` |
| S3 | A3 and A4 | `media_requested` only when the turn comes; transcribed once `provide_media` arrives | `tests/integration/transcriptions.spec.ts:271` |
| S4 | A5 and E7 | Asked again when not given in time; rejected after the last question | `tests/integration/transcriptions.spec.ts:357` |
| S5 | A6 | The newest address by `fired_at` counts, whatever the order of arrival | `tests/integration/request-lifecycle.spec.ts:237` |
| S6 | A8 | A new address asked for when the one given expired before planning; fails once the questions run out | `tests/integration/transcriptions.spec.ts:428` |
| S7 | E8 | A batch of media taken with one read and two writes; the request with a refused address rejected | `tests/integration/request-lifecycle.spec.ts:218` |
| S8 | E4 | Request rejected and `transcription_failed` for an address that may not be read | `tests/integration/orders.spec.ts:142` |
| S9 | E2 | An order off its schema acknowledged and ignored; one with unknown fields taken; one with a NUL character set aside once | `tests/integration/orders.spec.ts:166`, `tests/integration/orders.spec.ts:155`, `tests/integration/orders.spec.ts:180` |
| S10 | E1 | Sealed address taken; unsigned, clear or altered orders rejected | `tests/integration/order-security.spec.ts:109`, `tests/integration/order-security.spec.ts:121` |
| S11 | E5 | The other orders of a batch applied; the attempt counted on the failing order alone | `tests/integration/request-lifecycle.spec.ts:177` |
| S12 | E6 | Request of an order out of attempts failed with `transcription_failed` | `tests/integration/request-lifecycle.spec.ts:199` |
| S13 | A2 | A `request.uuid` past its retention transcribes nothing again | `tests/integration/request-lifecycle.spec.ts:154` |
| S14 | A9 | A large result cut into ordered parts that join back into the whole | `tests/integration/transcriptions.spec.ts:650` |
| S15 | A10 | `review` in every part of `transcription_completed` | `tests/integration/transcriptions.spec.ts:159` |
| S16 | Step 8 and A12 | Events sent once, signed; an event nobody listens to counted as published | `tests/integration/publisher.spec.ts:32`, `tests/integration/publisher.spec.ts:72` |
| S17 | Step 9 | Every event the service publishes is as AsyncAPI describes it | `tests/contract/asyncapi.spec.ts:73` |
| S18 | Step 1 and E8 | `transcript_mode` and `region_max_seconds` taken and stored; an order without them stored as before; `clean`, or a region longer than the model takes, ends with `option_unsupported` | `tests/unit/requests.spec.ts:164`, `tests/integration/transcript-options.spec.ts:142`, `tests/integration/transcript-options.spec.ts:163` |

## Specification

Behaviour source of truth: [specification.puml](./specification.puml)

### The order

![The order](./specification.svg)

### The medium and the outcome

![The medium and the outcome](./specification-media.svg)
