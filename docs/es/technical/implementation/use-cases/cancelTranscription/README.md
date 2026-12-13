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
| `TranscriptionsController.cancel` | controlador | `src/modules/requests/transcriptions.controller.ts:95` | sí |
| `RequestsService.cancel` | servicio | `src/modules/requests/requests.service.ts:104` | sí |
| `RequestsService.cancelOrder` | servicio | `src/modules/requests/requests.service.ts:118` | sí |
| `RequestLedger.cancel` | registro | `src/modules/requests/request-ledger.ts:102` | sí |
| `RequestLedger.forgetWork` | registro | `src/modules/requests/request-ledger.ts:124` | sí |
| `CancelTranscriptionOrderSchema` | esquema | `src/modules/requests/request.schemas.ts:52` | sí |

## Pruebas

| Prueba | Cubre | Ubicación |
| --- | --- | --- |
| cancels a request, erases what is left of it and skips the windows that had not started | flujo principal | `tests/integration/transcriptions.spec.ts:199` |
| erases the result of a completed request when it is canceled | RN-014 | `tests/integration/transcriptions.spec.ts:219` |
| cancels a request whichever order arrives first | RN-009, A2 | `tests/integration/orders.spec.ts:108` |
