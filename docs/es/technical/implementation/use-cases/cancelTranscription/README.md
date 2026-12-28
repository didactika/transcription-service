---
id: UC-006
name: cancelTranscription
title: Cancelar una transcripción
status: draft
origin: code
sourceOfTruth: code
---

# UC-006 Cancelar una transcripción — implementación

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | [Requisitos](../../../requirements/use-cases/cancelTranscription/README.md) | [Análisis](../../../analysis/use-cases/cancelTranscription/README.md) | [Diseño](../../../design/use-cases/cancelTranscription/README.md) | **Implementación** | [Pruebas](../../../implementation/use-cases/cancelTranscription/README.md#pruebas) |

Diseño: [README](../../../design/use-cases/cancelTranscription/README.md)

## Código

| Elemento | Tipo | Ubicación | Verificado |
| --- | --- | --- | --- |
| `TranscriptionsController.cancel` | controlador | `src/modules/requests/transcriptions.controller.ts:107` | sí |
| `RequestsService.cancel` | servicio | `src/modules/requests/requests.service.ts:168` | sí |
| `RequestsService.owned` | servicio | `src/modules/requests/requests.service.ts:330` | sí |
| `RequestsService.cancelOrders` | servicio | `src/modules/requests/requests.service.ts:118` | sí |
| `RequestLedger.cancel` | registro | `src/modules/requests/request-ledger.ts:158` | sí |
| `RequestLedger.closeWork` | registro | `src/modules/requests/request-ledger.ts:629` | sí |
| `SkipReasons.of` | dominio | `src/modules/transcription/skip-reasons.ts:12` | sí |
| `RequestEndedError` | dominio | `src/modules/transcription/request-ended.error.ts:4` | sí |
| `CancelTranscriptionOrderSchema` | esquema | `src/modules/requests/request.schemas.ts:121` | sí |

## Pruebas

| Prueba | Cubre | Ubicación |
| --- | --- | --- |
| cancels a request, erases what is left of it and skips the windows that had not started | S1, flujo principal | `tests/integration/transcriptions.spec.ts:542` |
| leaves a completed request as it is when it is canceled, with its result and without transcription_canceled | S2, A2, RN-014 | `tests/integration/transcriptions.spec.ts:566` |
| gives no result for a canceled transcription, and keeps it canceled when asked to cancel again | S3, A2 | `tests/integration/api-edges.spec.ts:132` |
| cancels a request whichever order arrives first | S4, A1, A3, RN-009 | `tests/integration/orders.spec.ts:124` |
| records the orders of the bus in batches and applies them in one pass of the worker, cancellations first | S5, A1 | `tests/integration/transcriptions.spec.ts:251` |
| keeps a tombstone of a request past its retention, so that its request.uuid transcribes nothing again | S6, A4 | `tests/integration/request-lifecycle.spec.ts:154` |
| cancels once when a transcription is canceled several times at once | S7, A5 | `tests/integration/api-edges.spec.ts:109` |
| lets transcriptions:read_all read the transcriptions of others, never cancel them nor take their request.uuid | S8, E3 | `tests/integration/api-edges.spec.ts:117` |
| releases a medium prepared for a request canceled meanwhile, also when none of its languages has a model | S9, paso 6 | `tests/integration/request-lifecycle.spec.ts:91` |
| releases a medium read again for a request canceled meanwhile | S9, paso 6 | `tests/integration/request-lifecycle.spec.ts:107` |
| releases the dedupe key of skipped work, so the same work can be queued again | paso 4 | `tests/integration/queue-leases.spec.ts:67` |
| la protección de las rutas de la API: `401` y `429`, probada con la lista | E1 | `tests/integration/rate-limits.spec.ts:51` |
| Sin prueba automática de un `uuid` que no lo es | E2 | — |
| confirma e ignora una orden que no cumple su esquema (probada con `transcribe_media`; todas las órdenes se tratan igual) | E4 | `tests/integration/orders.spec.ts:166` |
