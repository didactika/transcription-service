---
id: UC-005
name: readResult
title: Leer un resultado
status: draft
origin: code
sourceOfTruth: code
---

# UC-005 Leer un resultado — implementación

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | [Requisitos](../../../requirements/use-cases/readResult/README.md) | [Análisis](../../../analysis/use-cases/readResult/README.md) | [Diseño](../../../design/use-cases/readResult/README.md) | **Implementación** | [Pruebas](../../../implementation/use-cases/readResult/README.md#pruebas) |

Diseño: [README](../../../design/use-cases/readResult/README.md)

## Código

| Elemento | Tipo | Ubicación | Verificado |
| --- | --- | --- | --- |
| `TranscriptionsController.result` | controlador | `src/modules/requests/transcriptions.controller.ts:79` | sí |
| `RequestsService.result` | servicio | `src/modules/requests/requests.service.ts:197` | sí |
| `ResultQuerySchema` | esquema | `src/modules/requests/request.schemas.ts:63` | sí |
| `SubtitleFormats` | formatos | `src/modules/assembly/subtitle-formats.ts` | sí |

## Pruebas

| Prueba | Cubre | Ubicación |
| --- | --- | --- |
| gives the result as WebVTT, SubRip, text and JSON with the words when they were asked for | flujo principal | `tests/integration/transcriptions.spec.ts:90` |
| answers 409 for a result not ready yet and 410 for one past its retention | A1, A2, RN-008 | `tests/integration/transcriptions.spec.ts:278` |
| writes WebVTT with escaped text and language spans | flujo principal | `tests/unit/domain.spec.ts:64` |
| writes SubRip and plain text | flujo principal | `tests/unit/domain.spec.ts:68` |
