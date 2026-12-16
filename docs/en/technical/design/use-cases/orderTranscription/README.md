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
| `OrderSubscriberService` | consumer | `src/modules/orders/order-subscriber.service.ts` |
| `MessageGuard` | security | `src/modules/events/security/message-guard.ts` |
| `OrderIntake` | recorder | `src/modules/orders/order-intake.ts` |
| `OrderIntakeRunner`, `OrderIntakeFailures` | job runner | `src/modules/requests/order-intake.runner.ts`, `order-intake-failures.ts` |
| `RequestsService.submitOrders` | service | `src/modules/requests/requests.service.ts` |
| `EventOutbox` | outbox | `src/modules/events/event-outbox.ts` |
| `EventPublisherService` | relay | `src/modules/events/event-publisher.service.ts` |
| `TranscriptParts` | events | `src/modules/assembly/transcript-parts.ts` |

## Sequence

![Sequence](./sequence.svg)

## Contracts

| Operation | Input | Output | Errors |
| --- | --- | --- | --- |
| `<namespace>.transcribe_media` | `uuid`, `fired_at`, `request` (`uuid` required), `media`, `options` | the events below | acknowledged without effect: off schema, bad signature, repeated |
| `<namespace>.transcription_started` | `request`, `transcription` (`duration_seconds`, `speech_seconds`, `windows_total`) |  |  |
| `<namespace>.language_detected` | `request`, `language`, `languages` |  |  |
| `<namespace>.transcription_completed` | `request`, `transcript` (part, parts, segments, sha256), `metrics` |  |  |
| `<namespace>.transcription_failed` | `request`, `failure` (`reason_code`, `message`, `retryable`, `attempts`, `side`) |  |  |
| `<namespace>.notification_generated` | `notification` (`kind`, `severity`, `details_version`, `details`; `details.order` for an order out of attempts) |  |  |

## Data touched

| Table or entity | Operation |
| --- | --- |
| `resilientmq.inbox_events` | insert |
| `transcription.request` | insert |
| `transcription.request_tombstone` | read, to create nothing for a `request.uuid` past its retention |
| `resilientmq.outbox_events` | insert, then sent |
| `operations.process_queue` | insert `ORDER_INTAKE` and `TRANSCRIPTION_PLAN` |
