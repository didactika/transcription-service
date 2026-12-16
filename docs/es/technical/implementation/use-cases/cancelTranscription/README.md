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
| `TranscriptionsController.cancel` | controlador | `src/modules/requests/transcriptions.controller.ts:100` | sí |
| `RequestsService.cancel` | servicio | `src/modules/requests/requests.service.ts:163` | sí |
| `RequestsService.cancelOrders` | servicio | `src/modules/requests/requests.service.ts:117` | sí |
| `RequestLedger.cancel` | registro | `src/modules/requests/request-ledger.ts:151` | sí |
| `RequestLedger.closeWork` | registro | `src/modules/requests/request-ledger.ts:621` | sí |
| `SkipReasons` | registro | `src/modules/transcription/skip-reasons.ts:5` | sí |
| `CancelTranscriptionOrderSchema` | esquema | `src/modules/requests/request.schemas.ts:67` | sí |

## Pruebas

| Prueba | Cubre | Ubicación |
| --- | --- | --- |
| cancels a request, erases what is left of it and skips the windows that had not started | flujo principal | `tests/integration/transcriptions.spec.ts:499` |
| leaves a completed request as it is when it is canceled, with its result and without transcription_canceled | RN-014, A1 | `tests/integration/transcriptions.spec.ts:523` |
| cancels a request whichever order arrives first | RN-009, A2 | `tests/integration/orders.spec.ts:124` |
| keeps a tombstone of a request past its retention, so that its request.uuid transcribes nothing again | A3 | `tests/integration/request-lifecycle.spec.ts:153` |
