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
| `OrderSubscriberService` | consumidor | `src/modules/orders/order-subscriber.service.ts` |
| `MessageGuard` | seguridad | `src/modules/events/security/message-guard.ts` |
| `RequestsService.submitOrder` | servicio | `src/modules/requests/requests.service.ts` |
| `EventOutbox` | bandeja de salida | `src/modules/events/event-outbox.ts` |
| `EventPublisherService` | reenvío | `src/modules/events/event-publisher.service.ts` |
| `TranscriptParts` | eventos | `src/modules/assembly/transcript-parts.ts` |

## Secuencia

![Secuencia](./sequence.svg)

## Contratos

| Operación | Entrada | Salida | Errores |
| --- | --- | --- | --- |
| `<namespace>.transcribe_media` | `uuid`, `fired_at`, `request` (`uuid` obligatorio), `media`, `options` | los eventos de abajo | confirmada sin efecto: fuera de esquema, firma mala, repetida |
| `<namespace>.transcription_started` | `request`, `transcription` (`duration_seconds`, `speech_seconds`, `windows_total`) |  |  |
| `<namespace>.language_detected` | `request`, `language`, `languages` |  |  |
| `<namespace>.transcription_completed` | `request`, `transcript` (parte, partes, segmentos, sha256), `metrics` |  |  |
| `<namespace>.transcription_failed` | `request`, `failure` (`reason_code`, `message`, `retryable`, `attempts`) |  |  |

## Datos que toca

| Tabla o entidad | Operación |
| --- | --- |
| `resilientmq.inbox_events` | inserta |
| `transcription.request` | inserta |
| `resilientmq.outbox_events` | inserta y después envía |
| `operations.process_queue` | inserta `TRANSCRIPTION_PLAN` |
