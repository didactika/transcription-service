---
id: UC-006
name: cancelTranscription
title: Cancelar una transcripción
status: draft
origin: code
sourceOfTruth: code
---

# UC-006 Cancelar una transcripción — realización de diseño

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | [Requisitos](../../../requirements/use-cases/cancelTranscription/README.md) | [Análisis](../../../analysis/use-cases/cancelTranscription/README.md) | **Diseño** | [Implementación](../../../implementation/use-cases/cancelTranscription/README.md) | [Pruebas](../../../implementation/use-cases/cancelTranscription/README.md#pruebas) |

Análisis: [README](../../../analysis/use-cases/cancelTranscription/README.md)

## Elementos

| Elemento de diseño | Tipo | Destino en el código |
| --- | --- | --- |
| `TranscriptionsController.cancel` | ruta HTTP | `src/modules/requests/transcriptions.controller.ts` |
| `RequestsService.cancel`, `owned`, `cancelOrders` | servicio | `src/modules/requests/requests.service.ts` |
| `OrderIntakeRunner` | ejecutor | `src/modules/requests/order-intake.runner.ts` |
| `RequestLedger.cancel`, `closeWork` | registro | `src/modules/requests/request-ledger.ts` |
| `SkipReasons`, `RequestEndedError` | trabajos de una solicitud terminada | `src/modules/transcription/skip-reasons.ts`, `request-ended.error.ts` |
| `CancelTranscriptionOrderSchema` | esquema | `src/modules/requests/request.schemas.ts` |

## Secuencia

![Secuencia](./sequence.svg)

## Contratos

| Operación | Entrada | Salida | Errores |
| --- | --- | --- | --- |
| `DELETE /v1/transcriptions/{uuid}` | uuid | `202` la solicitud, cancelada o tal como terminó | `400`, `401`, `403`, `404 not_found` (también una solicitud de otro solicitante con `transcriptions:read_all`), `429` |
| `<namespace>.cancel_transcription` | `uuid`, `fired_at`, `request.uuid` | `transcription_canceled`, para una solicitud cancelada ahora o todavía desconocida | confirmada sin efecto: fuera de esquema, firma mala, repetida, solicitud ya terminada o pasada su retención |

## Datos que toca

| Tabla o entidad | Operación |
| --- | --- |
| `transcription.request` | actualiza a `CANCELED` mientras todavía está en curso (dirección olvidada, historial `canceled`), o inserta `CANCELED` (`canceled_before_arrival`) |
| `transcription.request_tombstone` | lee, para dejar en paz una solicitud pasada su retención |
| `transcription.media_window` | borra |
| `operations.engine_call` | actualiza a `failed` las llamadas todavía `started` o `retrying` |
| `operations.process_queue` | actualiza a `SKIPPED` (`request_canceled`) el plan, las ventanas y el montaje en cola, liberando su clave; inserta `MEDIA_RELEASE` |
| `operations.audit_log` | inserta `cancel_transcription` (HTTP) |
| `resilientmq.outbox_events` | inserta `transcription_canceled` |
