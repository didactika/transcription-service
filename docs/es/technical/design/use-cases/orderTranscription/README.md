---
id: UC-002
name: orderTranscription
title: Pedir una transcripción por el bus
status: draft
origin: code
sourceOfTruth: code
---

# UC-002 Pedir una transcripción por el bus — realización de diseño

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | [Requisitos](../../../requirements/use-cases/orderTranscription/README.md) | [Análisis](../../../analysis/use-cases/orderTranscription/README.md) | **Diseño** | [Implementación](../../../implementation/use-cases/orderTranscription/README.md) | [Pruebas](../../../implementation/use-cases/orderTranscription/README.md#pruebas) |

Análisis: [README](../../../analysis/use-cases/orderTranscription/README.md)

## Elementos

| Elemento de diseño | Tipo | Destino en el código |
| --- | --- | --- |
| `OrderSubscriberService`, `handlers`, `parse` | consumidor | `src/modules/orders/order-subscriber.service.ts` |
| `StorableInbox` | bandeja de entrada | `src/modules/events/storable-inbox.ts` |
| `MessageGuard` | seguridad | `src/modules/events/security/message-guard.ts` |
| `TranscribeMediaOrderSchema`, `ProvideMediaOrderSchema`, `CancelTranscriptionOrderSchema` | esquemas | `src/modules/requests/request.schemas.ts` |
| `OrderIntake` | registrador | `src/modules/orders/order-intake.ts` |
| `OrderIntakeRunner`, `OrderIntakeFailures`, `inSavepoint` | ejecutor | `src/modules/requests/order-intake.runner.ts`, `order-intake-failures.ts`, `src/database/savepoint.ts` |
| `RequestsService.submitOrders`, `provideMedia`, `cancelOrders` | servicio | `src/modules/requests/requests.service.ts` |
| `RequestLedger.open`, `openFailed`, `giveMedia`, `askForMedium`, `askAgainForMedium`, `renewMedium` | registro | `src/modules/requests/request-ledger.ts` |
| `MediaRequests` | medios | `src/modules/transcription/media-requests.ts` |
| `EventOutbox` | bandeja de salida | `src/modules/events/event-outbox.ts` |
| `EventPublisherService`, `SteadyEventPublisher`, `OutboxSettlement` | reenvío | `src/modules/events/` |
| `TranscriptParts` | eventos | `src/modules/assembly/transcript-parts.ts` |

## Secuencia

### Anotación de una orden

![Anotación de una orden](./sequence.svg)

### Aplicación de un lote

![Aplicación de un lote](./sequence-apply.svg)

### El medio pedido

![El medio pedido](./sequence-media.svg)

### Los eventos

![Los eventos](./sequence-events.svg)

## Contratos

| Operación | Entrada | Salida | Errores |
| --- | --- | --- | --- |
| `<namespace>.transcribe_media` | `uuid`, `fired_at`, `request` (`uuid` obligatorio, `reference`, `priority`), `media` (`url` opcional, `content_type`, `duration_seconds`), `options` | los eventos de abajo | confirmada sin efecto: fuera de esquema, NUL o UTF-16 roto, firma mala, dirección en claro, repetida; `transcription_failed` para una dirección que no se puede leer |
| `<namespace>.provide_media` | `uuid`, `fired_at`, `request.uuid`, `media` (`url`, `content_type`, `duration_seconds`) | la solicitud pasa a `preparing`, o sus ventanas se despiertan | confirmada sin efecto: como arriba, o la solicitud no espera su medio; `transcription_failed` para una dirección que no se puede leer |
| `<namespace>.media_requested` | `request`, `attempt` | pide `provide_media` |  |
| `<namespace>.language_detected` | `request`, `language`, `languages` (`language`, `speech_seconds`, `share`, `confidence`) |  |  |
| `<namespace>.transcription_started` | `request`, `transcription` (`duration_seconds`, `speech_seconds`, `windows_total`) |  |  |
| `<namespace>.transcription_completed` | `request`, `transcript` (`language`, `languages`, `duration_seconds`, `segment_count`, `sha256`, `bytes`, `review`, `part`, `segments`), `metrics` (`duration_ms`, `model`) |  |  |
| `<namespace>.transcription_failed` | `request`, `failure` (`reason_code`, `side`, `message`, `retryable`, `attempts`) |  |  |
| `<namespace>.transcription_canceled` | `request` |  |  |
| `<namespace>.notification_generated` | `notification` (`kind`, `severity`, `details_version`, `details`; `details.order` para una orden que agotó sus intentos) |  |  |

## Datos que toca

| Tabla o entidad | Operación |
| --- | --- |
| `resilientmq.inbox_events` | inserta, por identificador de mensaje |
| `operations.process_queue` | inserta `ORDER_INTAKE` (cancelaciones 1, medios 2, solicitudes nuevas 10), después `COMPLETED`, `RETRYING` o `FAILED`; inserta `TRANSCRIPTION_PLAN` |
| `transcription.request` | inserta `QUEUED`, o `REJECTED` con su fallo; actualiza a `AWAITING_MEDIA`, `PREPARING` o con la nueva dirección |
| `transcription.request_tombstone` | lee, para no crear nada con un `request.uuid` pasado su retención |
| `resilientmq.outbox_events` | inserta, y después se envía y se liquida |
