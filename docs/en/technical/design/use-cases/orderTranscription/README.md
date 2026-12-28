---
id: UC-002
name: orderTranscription
title: Order a transcription on the bus
status: draft
origin: code
sourceOfTruth: code
---

# UC-002 Order a transcription on the bus — design realization

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | [Requirements](../../../requirements/use-cases/orderTranscription/README.md) | [Analysis](../../../analysis/use-cases/orderTranscription/README.md) | **Design** | [Implementation](../../../implementation/use-cases/orderTranscription/README.md) | [Tests](../../../implementation/use-cases/orderTranscription/README.md#tests) |

Analysis: [README](../../../analysis/use-cases/orderTranscription/README.md)

## Elements

| Design element | Kind | Code target |
| --- | --- | --- |
| `OrderSubscriberService`, `handlers`, `parse` | consumer | `src/modules/orders/order-subscriber.service.ts` |
| `StorableInbox` | inbox | `src/modules/events/storable-inbox.ts` |
| `MessageGuard` | security | `src/modules/events/security/message-guard.ts` |
| `TranscribeMediaOrderSchema`, `ProvideMediaOrderSchema`, `CancelTranscriptionOrderSchema` | schemas | `src/modules/requests/request.schemas.ts` |
| `OrderIntake` | recorder | `src/modules/orders/order-intake.ts` |
| `OrderIntakeRunner`, `OrderIntakeFailures`, `inSavepoint` | job runner | `src/modules/requests/order-intake.runner.ts`, `order-intake-failures.ts`, `src/database/savepoint.ts` |
| `RequestsService.submitOrders`, `provideMedia`, `cancelOrders` | service | `src/modules/requests/requests.service.ts` |
| `RequestLedger.open`, `openFailed`, `giveMedia`, `askForMedium`, `askAgainForMedium`, `renewMedium` | ledger | `src/modules/requests/request-ledger.ts` |
| `MediaRequests` | media | `src/modules/transcription/media-requests.ts` |
| `EventOutbox` | outbox | `src/modules/events/event-outbox.ts` |
| `EventPublisherService`, `SteadyEventPublisher`, `OutboxSettlement` | relay | `src/modules/events/` |
| `TranscriptParts` | events | `src/modules/assembly/transcript-parts.ts` |

## Sequence

### Recording an order

![Recording an order](./sequence.svg)

### Applying a batch

![Applying a batch](./sequence-apply.svg)

### The medium asked for

![The medium asked for](./sequence-media.svg)

### The events

![The events](./sequence-events.svg)

## Contracts

| Operation | Input | Output | Errors |
| --- | --- | --- | --- |
| `<namespace>.transcribe_media` | `uuid`, `fired_at`, `request` (`uuid` required, `reference`, `priority`), `media` (`url` optional, `content_type`, `duration_seconds`), `options` | the events below | acknowledged without effect: off schema, NUL or broken UTF-16, bad signature, address in clear, repeated; `transcription_failed` for an address that may not be read |
| `<namespace>.provide_media` | `uuid`, `fired_at`, `request.uuid`, `media` (`url`, `content_type`, `duration_seconds`) | the request moves to `preparing`, or its windows are woken | acknowledged without effect: as above, or the request does not wait for its medium; `transcription_failed` for an address that may not be read |
| `<namespace>.media_requested` | `request`, `attempt` | asks for `provide_media` |  |
| `<namespace>.language_detected` | `request`, `language`, `languages` (`language`, `speech_seconds`, `share`, `confidence`) |  |  |
| `<namespace>.transcription_started` | `request`, `transcription` (`duration_seconds`, `speech_seconds`, `windows_total`) |  |  |
| `<namespace>.transcription_completed` | `request`, `transcript` (`language`, `languages`, `duration_seconds`, `segment_count`, `sha256`, `bytes`, `review`, `part`, `segments`), `metrics` (`duration_ms`, `model`) |  |  |
| `<namespace>.transcription_failed` | `request`, `failure` (`reason_code`, `side`, `message`, `retryable`, `attempts`) |  |  |
| `<namespace>.transcription_canceled` | `request` |  |  |
| `<namespace>.notification_generated` | `notification` (`kind`, `severity`, `details_version`, `details`; `details.order` for an order out of attempts) |  |  |

## Data touched

| Table or entity | Operation |
| --- | --- |
| `resilientmq.inbox_events` | insert, by message id |
| `operations.process_queue` | insert `ORDER_INTAKE` (cancellations 1, media 2, new requests 10), then `COMPLETED`, `RETRYING` or `FAILED`; insert `TRANSCRIPTION_PLAN` |
| `transcription.request` | insert `QUEUED`, or `REJECTED` with its failure; update to `AWAITING_MEDIA`, `PREPARING` or with the new address |
| `transcription.request_tombstone` | read, to create nothing for a `request.uuid` past its retention |
| `resilientmq.outbox_events` | insert, then sent and settled |
