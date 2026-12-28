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
| `OrderSubscriberService` | consumidor | `src/modules/orders/order-subscriber.service.ts:28` | sí |
| `OrderSubscriberService.handlers` | consumidor | `src/modules/orders/order-subscriber.service.ts:141` | sí |
| `OrderSubscriberService.parse` | consumidor | `src/modules/orders/order-subscriber.service.ts:175` | sí |
| `StorableInbox` | bandeja de entrada | `src/modules/events/storable-inbox.ts:16` | sí |
| `MessageGuard.check` | seguridad | `src/modules/events/security/message-guard.ts:71` | sí |
| `OrderIntake.accept` | registrador | `src/modules/orders/order-intake.ts:41` | sí |
| `OrderIntakeRunner.run` | ejecutor | `src/modules/requests/order-intake.runner.ts:51` | sí |
| `OrderIntakeRunner.apply` | ejecutor | `src/modules/requests/order-intake.runner.ts:92` | sí |
| `OrderIntakeFailures.settle` | ejecutor | `src/modules/requests/order-intake-failures.ts:30` | sí |
| `inSavepoint` | base de datos | `src/database/savepoint.ts:16` | sí |
| `TranscribeMediaOrderSchema` | esquema | `src/modules/requests/request.schemas.ts:108` | sí |
| `ProvideMediaOrderSchema` | esquema | `src/modules/requests/request.schemas.ts:115` | sí |
| `RequestsService.submitOrders` | servicio | `src/modules/requests/requests.service.ts:78` | sí |
| `RequestsService.provideMedia` | servicio | `src/modules/requests/requests.service.ts:135` | sí |
| `RequestLedger.openFailed` | registro | `src/modules/requests/request-ledger.ts:115` | sí |
| `RequestLedger.askForMedium` | registro | `src/modules/requests/request-ledger.ts:257` | sí |
| `RequestLedger.askAgainForMedium` | registro | `src/modules/requests/request-ledger.ts:281` | sí |
| `RequestLedger.renewMedium` | registro | `src/modules/requests/request-ledger.ts:304` | sí |
| `RequestLedger.giveMedia` | registro | `src/modules/requests/request-ledger.ts:339` | sí |
| `MediaRequests` | medios | `src/modules/transcription/media-requests.ts:24` | sí |
| `MediaRequests.sweep` | medios | `src/modules/transcription/media-requests.ts:95` | sí |
| `EventOutbox.record` | bandeja de salida | `src/modules/events/event-outbox.ts:35` | sí |
| `EventPublisherService` | reenvío | `src/modules/events/event-publisher.service.ts:15` | sí |
| `SteadyEventPublisher` | reenvío | `src/modules/events/steady-event-publisher.ts:21` | sí |
| `OutboxSettlement` | reenvío | `src/modules/events/outbox-settlement.ts:19` | sí |
| `TranscriptParts.split` | eventos | `src/modules/assembly/transcript-parts.ts:52` | sí |

## Pruebas

| Prueba | Cubre | Ubicación |
| --- | --- | --- |
| stores a transcribe_media order as a request and queues its plan, once however often it arrives | S1, A1 | `tests/integration/orders.spec.ts:105` |
| opens one consumer however often it is started | paso 1 | `tests/integration/orders.spec.ts:101` |
| records the orders of the bus in batches and applies them in one pass of the worker, cancellations first | S2, pasos 4 y 5 | `tests/integration/transcriptions.spec.ts:251` |
| asks for the medium of an order only when its turn comes, and transcribes once it is given | S3, A3, A4, RN-023 | `tests/integration/transcriptions.spec.ts:271` |
| asks again for a medium not given in time, and fails the request after the last question | S4, A5, E7 | `tests/integration/transcriptions.spec.ts:357` |
| keeps the newest address of a request, by fired_at, whatever order its provide_media orders arrive in | S5, A6, RN-024 | `tests/integration/request-lifecycle.spec.ts:237` |
| asks for a new address when the one given expired before planning, and fails once the questions run out | S6, A8 | `tests/integration/transcriptions.spec.ts:428` |
| takes the media of a batch with one read and two writes, and rejects the request whose address may not be read | S7, E8 | `tests/integration/request-lifecycle.spec.ts:218` |
| plans a request whose medium arrives while the job that asked for it is still running | A4 | `tests/integration/transcriptions.spec.ts:387` |
| fails an order whose address may not be read and tells it with an event | S8, E4 | `tests/integration/orders.spec.ts:142` |
| acknowledges and ignores an order that does not follow its schema | S9, E2 | `tests/integration/orders.spec.ts:166` |
| takes an order with fields it does not know, at any level, and leaves them out | S9, paso 3 | `tests/integration/orders.spec.ts:155` |
| records once, and sets aside, an order with a NUL character or broken UTF-16, which the inbox could not store as it came | S9, E2 | `tests/integration/orders.spec.ts:180` |
| takes a signed order whose address comes sealed, and stores the address opened | S10, paso 2 | `tests/integration/order-security.spec.ts:109` |
| rejects an unsigned order, a signed one whose address comes in clear and one altered after signing | S10, E1, RN-013 | `tests/integration/order-security.spec.ts:121` |
| applies the other orders of a batch when one fails, and counts the attempt on the row of that order alone | S11, E5 | `tests/integration/request-lifecycle.spec.ts:177` |
| writes the other orders taken together when the database refuses one of them | E5 | `tests/integration/request-lifecycle.spec.ts:258` |
| fails the request of an order out of attempts with transcription_failed | S12, E6 | `tests/integration/request-lifecycle.spec.ts:199` |
| keeps a tombstone of a request past its retention, so that its request.uuid transcribes nothing again | S13, A2 | `tests/integration/request-lifecycle.spec.ts:154` |
| cuts a result too large for one event into ordered parts that join back into the whole | S14, A9, RN-010 | `tests/integration/transcriptions.spec.ts:650` |
| keeps the stretches the engine left out for review and gives them in the result and in the event | S15, A10, RN-022 | `tests/integration/transcriptions.spec.ts:159` |
| sends the facts of the outbox to the exchange with their routing key, once, signed | S16, paso 8, RN-011 | `tests/integration/publisher.spec.ts:32` |
| counts a fact nobody listens to as published, instead of sending it again for ever | S16, A12 | `tests/integration/publisher.spec.ts:72` |
| describes every event the service publishes, as it publishes it | S17 | `tests/contract/asyncapi.spec.ts:73` |
| takes every order example as the subscriber reads it | paso 3 | `tests/contract/asyncapi.spec.ts:67` |
| needs request.uuid and the envelope in an order | E2 | `tests/unit/requests.spec.ts:58` |
| stops the consumer before it writes the orders in hand, then the metrics, once however often it is stopped | paso 4 | `tests/unit/order-subscriber.spec.ts:9` |
| records a copy without NUL or halves of surrogate pairs, and leaves a clean message as it came | E2 | `tests/unit/storable-inbox.spec.ts:22` |
| cancela una solicitud llegue antes la orden que llegue | A11 | `tests/integration/orders.spec.ts:124` |
| corta las regiones de una orden a la longitud pedida y falla con `option_unsupported` la que el modelo no admite | E9, E10 | `tests/integration/transcript-options.spec.ts:142` |
| Sin prueba automática de un `provide_media` para una solicitud que no espera, ni de la cola de reintento | A7, E3 | — |
