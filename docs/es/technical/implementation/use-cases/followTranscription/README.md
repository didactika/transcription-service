---
id: UC-004
name: followTranscription
title: Seguir las transcripciones
status: draft
origin: code
sourceOfTruth: code
---

# UC-004 Seguir las transcripciones — implementación

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | [Requisitos](../../../requirements/use-cases/followTranscription/README.md) | [Análisis](../../../analysis/use-cases/followTranscription/README.md) | [Diseño](../../../design/use-cases/followTranscription/README.md) | **Implementación** | [Pruebas](../../../implementation/use-cases/followTranscription/README.md#pruebas) |

Diseño: [README](../../../design/use-cases/followTranscription/README.md)

## Código

| Elemento | Tipo | Ubicación | Verificado |
| --- | --- | --- | --- |
| `TranscriptionsController.get`, `list` | controlador | `src/modules/requests/transcriptions.controller.ts:52`, `:65` | sí |
| `RequestsService.get` | servicio | `src/modules/requests/requests.service.ts:157` | sí |
| `RequestsService.list` | servicio | `src/modules/requests/requests.service.ts:168` | sí |
| `RequestsService.visible` | regla | `src/modules/requests/requests.service.ts:283` | sí |
| `RequestViews` | vista | `src/modules/requests/request.views.ts` | sí |
| Cursores | utilidad | `src/shared/utils/cursor.utils.ts` | sí |

## Pruebas

| Prueba | Cubre | Ubicación |
| --- | --- | --- |
| lists by status and by reference, page by page, and shows each requester only its own | flujo principal, RN-007 | `tests/integration/transcriptions.spec.ts:257` |
| writes and reads cursors and refuses foreign ones | A2 | `tests/unit/shared.spec.ts:57` |
| answers every operation as the contract describes | contrato | `tests/contract/openapi.spec.ts:51` |
