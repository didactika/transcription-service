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
| `RequestsService.cancel`, `cancelOrders` | servicio | `src/modules/requests/requests.service.ts` |
| `RequestLedger.cancel`, `closeWork` | registro | `src/modules/requests/request-ledger.ts` |

## Secuencia

![Secuencia](./sequence.svg)

## Contratos

| Operación | Entrada | Salida | Errores |
| --- | --- | --- | --- |
| `DELETE /v1/transcriptions/{uuid}` | uuid | `202` la solicitud, cancelada o tal como terminó | `401`, `403`, `404` |
| `<namespace>.cancel_transcription` | `uuid`, `fired_at`, `request.uuid` | `transcription_canceled`, solo para una solicitud cancelada ahora | confirmada sin efecto: fuera de esquema, repetida, solicitud ya terminada o pasada su retención |

## Datos que toca

| Tabla o entidad | Operación |
| --- | --- |
| `transcription.request` | actualiza a `CANCELED` mientras se trabaja en ella, o inserta cancelada |
| `transcription.request_tombstone` | lee, para dejar tranquila una solicitud pasada su retención |
| `transcription.media_window` | borra |
| `operations.engine_call` | actualiza a `failed` las llamadas aún abiertas |
| `operations.process_queue` | actualiza a `SKIPPED` los trabajos en cola (`request_canceled`), inserta `MEDIA_RELEASE` |
| `resilientmq.outbox_events` | inserta `transcription_canceled` |
