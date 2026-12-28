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
| `OrderSubscriberService` | consumer | `src/modules/orders/order-subscriber.service.ts:28` | yes |
| `OrderSubscriberService.handlers` | consumer | `src/modules/orders/order-subscriber.service.ts:141` | yes |
| `OrderSubscriberService.parse` | consumer | `src/modules/orders/order-subscriber.service.ts:175` | yes |
| `StorableInbox` | inbox | `src/modules/events/storable-inbox.ts:16` | yes |
| `MessageGuard.check` | security | `src/modules/events/security/message-guard.ts:71` | yes |
| `OrderIntake.accept` | recorder | `src/modules/orders/order-intake.ts:41` | yes |
| `OrderIntakeRunner.run` | runner | `src/modules/requests/order-intake.runner.ts:51` | yes |
| `OrderIntakeRunner.apply` | runner | `src/modules/requests/order-intake.runner.ts:92` | yes |
| `OrderIntakeFailures.settle` | runner | `src/modules/requests/order-intake-failures.ts:30` | yes |
| `inSavepoint` | database | `src/database/savepoint.ts:16` | yes |
| `TranscribeMediaOrderSchema` | schema | `src/modules/requests/request.schemas.ts:108` | yes |
| `ProvideMediaOrderSchema` | schema | `src/modules/requests/request.schemas.ts:115` | yes |
| `RequestsService.submitOrders` | service | `src/modules/requests/requests.service.ts:78` | yes |
| `RequestsService.provideMedia` | service | `src/modules/requests/requests.service.ts:135` | yes |
| `RequestLedger.openFailed` | ledger | `src/modules/requests/request-ledger.ts:115` | yes |
| `RequestLedger.askForMedium` | ledger | `src/modules/requests/request-ledger.ts:257` | yes |
| `RequestLedger.askAgainForMedium` | ledger | `src/modules/requests/request-ledger.ts:281` | yes |
| `RequestLedger.renewMedium` | ledger | `src/modules/requests/request-ledger.ts:304` | yes |
| `RequestLedger.giveMedia` | ledger | `src/modules/requests/request-ledger.ts:339` | yes |
| `MediaRequests` | media | `src/modules/transcription/media-requests.ts:24` | yes |
| `MediaRequests.sweep` | media | `src/modules/transcription/media-requests.ts:95` | yes |
| `EventOutbox.record` | outbox | `src/modules/events/event-outbox.ts:35` | yes |
| `EventPublisherService` | relay | `src/modules/events/event-publisher.service.ts:15` | yes |
| `SteadyEventPublisher` | relay | `src/modules/events/steady-event-publisher.ts:21` | yes |
| `OutboxSettlement` | relay | `src/modules/events/outbox-settlement.ts:19` | yes |
| `TranscriptParts.split` | events | `src/modules/assembly/transcript-parts.ts:52` | yes |

## Tests

| Test | Covers | Location |
| --- | --- | --- |
| stores a transcribe_media order as a request and queues its plan, once however often it arrives | S1, A1 | `tests/integration/orders.spec.ts:105` |
| opens one consumer however often it is started | step 1 | `tests/integration/orders.spec.ts:101` |
| records the orders of the bus in batches and applies them in one pass of the worker, cancellations first | S2, steps 4 and 5 | `tests/integration/transcriptions.spec.ts:251` |
| asks for the medium of an order only when its turn comes, and transcribes once it is given | S3, A3, A4, RN-023 | `tests/integration/transcriptions.spec.ts:271` |
| asks again for a medium not given in time, and fails the request after the last question | S4, A5, E7 | `tests/integration/transcriptions.spec.ts:357` |
| keeps the newest address of a request, by fired_at, whatever order its provide_media orders arrive in | S5, A6, RN-024 | `tests/integration/request-lifecycle.spec.ts:237` |
| asks for a new address when the one given expired before planning, and fails once the questions run out | S6, A8 | `tests/integration/transcriptions.spec.ts:428` |
| takes the media of a batch with one read and two writes, and rejects the request whose address may not be read | S7, E8 | `tests/integration/request-lifecycle.spec.ts:218` |
| plans a request whose medium arrives while the job that asked for it is still running | A4 | `tests/integration/transcriptions.spec.ts:387` |
| fails an order whose address may not be read and tells it with an event | S8, E4 | `tests/integration/orders.spec.ts:142` |
| acknowledges and ignores an order that does not follow its schema | S9, E2 | `tests/integration/orders.spec.ts:166` |
| takes an order with fields it does not know, at any level, and leaves them out | S9, step 3 | `tests/integration/orders.spec.ts:155` |
| records once, and sets aside, an order with a NUL character or broken UTF-16, which the inbox could not store as it came | S9, E2 | `tests/integration/orders.spec.ts:180` |
| takes a signed order whose address comes sealed, and stores the address opened | S10, step 2 | `tests/integration/order-security.spec.ts:109` |
| rejects an unsigned order, a signed one whose address comes in clear and one altered after signing | S10, E1, RN-013 | `tests/integration/order-security.spec.ts:121` |
| applies the other orders of a batch when one fails, and counts the attempt on the row of that order alone | S11, E5 | `tests/integration/request-lifecycle.spec.ts:177` |
| writes the other orders taken together when the database refuses one of them | E5 | `tests/integration/request-lifecycle.spec.ts:258` |
| fails the request of an order out of attempts with transcription_failed | S12, E6 | `tests/integration/request-lifecycle.spec.ts:199` |
| keeps a tombstone of a request past its retention, so that its request.uuid transcribes nothing again | S13, A2 | `tests/integration/request-lifecycle.spec.ts:154` |
| cuts a result too large for one event into ordered parts that join back into the whole | S14, A9, RN-010 | `tests/integration/transcriptions.spec.ts:650` |
| keeps the stretches the engine left out for review and gives them in the result and in the event | S15, A10, RN-022 | `tests/integration/transcriptions.spec.ts:159` |
| sends the facts of the outbox to the exchange with their routing key, once, signed | S16, step 8, RN-011 | `tests/integration/publisher.spec.ts:32` |
| counts a fact nobody listens to as published, instead of sending it again for ever | S16, A12 | `tests/integration/publisher.spec.ts:72` |
| describes every event the service publishes, as it publishes it | S17 | `tests/contract/asyncapi.spec.ts:73` |
| takes every order example as the subscriber reads it | step 3 | `tests/contract/asyncapi.spec.ts:67` |
| needs request.uuid and the envelope in an order | E2 | `tests/unit/requests.spec.ts:58` |
| stops the consumer before it writes the orders in hand, then the metrics, once however often it is stopped | step 4 | `tests/unit/order-subscriber.spec.ts:9` |
| records a copy without NUL or halves of surrogate pairs, and leaves a clean message as it came | E2 | `tests/unit/storable-inbox.spec.ts:22` |
| cancels a request whichever order arrives first | A11 | `tests/integration/orders.spec.ts:124` |
| cuts the regions of an order at the length it asks for, and fails one the model cannot take with `option_unsupported` | E9, E10 | `tests/integration/transcript-options.spec.ts:142` |
| No automated test of a `provide_media` for a request that does not wait, nor of the retry queue | A7, E3 | — |
