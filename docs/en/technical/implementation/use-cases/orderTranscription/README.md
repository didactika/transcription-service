---
id: UC-002
name: orderTranscription
title: Order a transcription on the bus
status: draft
origin: code
sourceOfTruth: code
---

# UC-002 Order a transcription on the bus — implementation

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | [Requirements](../../../requirements/use-cases/orderTranscription/README.md) | [Analysis](../../../analysis/use-cases/orderTranscription/README.md) | [Design](../../../design/use-cases/orderTranscription/README.md) | **Implementation** | [Tests](../../../implementation/use-cases/orderTranscription/README.md#tests) |

Design: [README](../../../design/use-cases/orderTranscription/README.md)

## Code

| Element | Kind | Location | Verified |
| --- | --- | --- | --- |
| `OrderSubscriberService` | consumer | `src/modules/orders/order-subscriber.service.ts:26` | yes |
| `OrderIntake` | recorder | `src/modules/orders/order-intake.ts:26` | yes |
| `OrderIntakeRunner` | runner | `src/modules/requests/order-intake.runner.ts:33` | yes |
| `OrderIntakeFailures` | runner | `src/modules/requests/order-intake-failures.ts:15` | yes |
| `inSavepoint` | database | `src/database/savepoint.ts:16` | yes |
| `OrderSubscriberService.handlers` | consumer | `src/modules/orders/order-subscriber.service.ts:138` | yes |
| `RequestsService.submitOrders` | service | `src/modules/requests/requests.service.ts:77` | yes |
| `TranscribeMediaOrderSchema` | schema | `src/modules/requests/request.schemas.ts:54` | yes |
| `MessageGuard` | security | `src/modules/events/security/message-guard.ts` | yes |
| `EventOutbox.record` | outbox | `src/modules/events/event-outbox.ts:35` | yes |
| `EventPublisherService` | relay | `src/modules/events/event-publisher.service.ts:15` | yes |
| `TranscriptParts` | events | `src/modules/assembly/transcript-parts.ts` | yes |

## Tests

| Test | Covers | Location |
| --- | --- | --- |
| stores a transcribe_media order as a request and queues its plan, once however often it arrives | main flow, RN-001 | `tests/integration/orders.spec.ts:105` |
| opens one consumer however often it is started | main flow | `tests/integration/orders.spec.ts:101` |
| records the orders of the bus in batches and applies them in one pass of the worker, cancellations first | main flow | `tests/integration/transcriptions.spec.ts:209` |
| applies the other orders of a batch when one fails, and counts the attempt on the row of that order alone | A5 | `tests/integration/request-lifecycle.spec.ts:176` |
| fails the request of an order out of attempts with transcription_failed | A5 | `tests/integration/request-lifecycle.spec.ts:198` |
| keeps a tombstone of a request past its retention, so that its request.uuid transcribes nothing again | RN-001, A4 | `tests/integration/request-lifecycle.spec.ts:153` |
| fails an order whose address may not be read and tells it with an event | A2 | `tests/integration/orders.spec.ts:142` |
| acknowledges and ignores an order that does not follow its schema | A1 | `tests/integration/orders.spec.ts:155` |
| takes a signed order whose address comes sealed, and stores the address opened | RN-013 | `tests/integration/order-security.spec.ts:109` |
| rejects an unsigned order, a signed one whose address comes in clear and one altered after signing | RN-013, A1 | `tests/integration/order-security.spec.ts:121` |
| sends the facts of the outbox to the exchange with their routing key, once, signed | RN-011 | `tests/integration/publisher.spec.ts:32` |
| cuts a result too large for one event into ordered parts that join back into the whole | RN-010 | `tests/integration/transcriptions.spec.ts:291` |
| describes every event the service publishes, as it publishes it | contract | `tests/contract/asyncapi.spec.ts:70` |
