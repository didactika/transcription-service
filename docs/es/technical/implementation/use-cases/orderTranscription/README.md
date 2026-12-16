---
id: UC-002
name: orderTranscription
title: Pedir una transcripción por el bus
status: draft
origin: code
sourceOfTruth: code
---

# UC-002 Pedir una transcripción por el bus — implementación

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | [Requisitos](../../../requirements/use-cases/orderTranscription/README.md) | [Análisis](../../../analysis/use-cases/orderTranscription/README.md) | [Diseño](../../../design/use-cases/orderTranscription/README.md) | **Implementación** | [Pruebas](../../../implementation/use-cases/orderTranscription/README.md#pruebas) |

Diseño: [README](../../../design/use-cases/orderTranscription/README.md)

## Código

| Elemento | Tipo | Ubicación | Verificado |
| --- | --- | --- | --- |
| `OrderSubscriberService` | consumidor | `src/modules/orders/order-subscriber.service.ts:26` | sí |
| `OrderIntake` | registrador | `src/modules/orders/order-intake.ts:26` | sí |
| `OrderIntakeRunner` | ejecutor | `src/modules/requests/order-intake.runner.ts:33` | sí |
| `OrderIntakeFailures` | ejecutor | `src/modules/requests/order-intake-failures.ts:15` | sí |
| `inSavepoint` | base de datos | `src/database/savepoint.ts:16` | sí |
| `OrderSubscriberService.handlers` | consumidor | `src/modules/orders/order-subscriber.service.ts:138` | sí |
| `RequestsService.submitOrders` | servicio | `src/modules/requests/requests.service.ts:77` | sí |
| `TranscribeMediaOrderSchema` | esquema | `src/modules/requests/request.schemas.ts:54` | sí |
| `MessageGuard` | seguridad | `src/modules/events/security/message-guard.ts` | sí |
| `EventOutbox.record` | bandeja de salida | `src/modules/events/event-outbox.ts:35` | sí |
| `EventPublisherService` | reenvío | `src/modules/events/event-publisher.service.ts:15` | sí |
| `TranscriptParts` | eventos | `src/modules/assembly/transcript-parts.ts` | sí |

## Pruebas

| Prueba | Cubre | Ubicación |
| --- | --- | --- |
| stores a transcribe_media order as a request and queues its plan, once however often it arrives | flujo principal, RN-001 | `tests/integration/orders.spec.ts:105` |
| opens one consumer however often it is started | flujo principal | `tests/integration/orders.spec.ts:101` |
| records the orders of the bus in batches and applies them in one pass of the worker, cancellations first | flujo principal | `tests/integration/transcriptions.spec.ts:209` |
| applies the other orders of a batch when one fails, and counts the attempt on the row of that order alone | A5 | `tests/integration/request-lifecycle.spec.ts:176` |
| fails the request of an order out of attempts with transcription_failed | A5 | `tests/integration/request-lifecycle.spec.ts:198` |
| keeps a tombstone of a request past its retention, so that its request.uuid transcribes nothing again | RN-001, A4 | `tests/integration/request-lifecycle.spec.ts:153` |
| fails an order whose address may not be read and tells it with an event | A2 | `tests/integration/orders.spec.ts:142` |
| acknowledges and ignores an order that does not follow its schema | A1 | `tests/integration/orders.spec.ts:155` |
| takes a signed order whose address comes sealed, and stores the address opened | RN-013 | `tests/integration/order-security.spec.ts:109` |
| rejects an unsigned order, a signed one whose address comes in clear and one altered after signing | RN-013, A1 | `tests/integration/order-security.spec.ts:121` |
| sends the facts of the outbox to the exchange with their routing key, once, signed | RN-011 | `tests/integration/publisher.spec.ts:32` |
| cuts a result too large for one event into ordered parts that join back into the whole | RN-010 | `tests/integration/transcriptions.spec.ts:291` |
| describes every event the service publishes, as it publishes it | contrato | `tests/contract/asyncapi.spec.ts:70` |
