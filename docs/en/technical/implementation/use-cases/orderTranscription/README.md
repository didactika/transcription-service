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
| `OrderSubscriberService` | consumer | `src/modules/orders/order-subscriber.service.ts:24` | yes |
| `OrderSubscriberService.handlers` | consumer | `src/modules/orders/order-subscriber.service.ts:104` | yes |
| `RequestsService.submitOrder` | service | `src/modules/requests/requests.service.ts:70` | yes |
| `TranscribeMediaOrderSchema` | schema | `src/modules/requests/request.schemas.ts:45` | yes |
| `MessageGuard` | security | `src/modules/events/security/message-guard.ts` | yes |
| `EventOutbox.record` | outbox | `src/modules/events/event-outbox.ts:35` | yes |
| `EventPublisherService` | relay | `src/modules/events/event-publisher.service.ts:13` | yes |
| `TranscriptParts` | events | `src/modules/assembly/transcript-parts.ts` | yes |

## Tests

| Test | Covers | Location |
| --- | --- | --- |
| stores a transcribe_media order as a request and queues its plan, once however often it arrives | main flow, RN-001 | `tests/integration/orders.spec.ts:91` |
| fails an order whose address may not be read and tells it with an event | A2 | `tests/integration/orders.spec.ts:125` |
| acknowledges and ignores an order that does not follow its schema | A1 | `tests/integration/orders.spec.ts:138` |
| takes a signed order whose address comes sealed, and stores the address opened | RN-013 | `tests/integration/order-security.spec.ts:104` |
| rejects an unsigned order, a signed one whose address comes in clear and one altered after signing | RN-013, A1 | `tests/integration/order-security.spec.ts:116` |
| sends the facts of the outbox to the exchange with their routing key, once, signed | RN-011 | `tests/integration/publisher.spec.ts:31` |
| cuts a result too large for one event into ordered parts that join back into the whole | RN-010 | `tests/integration/transcriptions.spec.ts:291` |
| describes every event the service publishes, as it publishes it | contract | `tests/contract/asyncapi.spec.ts:70` |
