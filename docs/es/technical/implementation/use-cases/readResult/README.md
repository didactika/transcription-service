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
| `TranscriptionsController.result` | controlador | `src/modules/requests/transcriptions.controller.ts:91` | sí |
| `ResultQuerySchema` | esquema | `src/modules/requests/request.schemas.ts:139` | sí |
| `RequestsService.result` | servicio | `src/modules/requests/requests.service.ts:239` | sí |
| `RequestViews.result` (da `review`) | vista | `src/modules/requests/request.views.ts:59` | sí |
| `SubtitleFormats` | formatos | `src/modules/assembly/subtitle-formats.ts:6` | sí |
| `TranscriptParts.canonical` | formatos | `src/modules/assembly/transcript-parts.ts:23` | sí |

## Pruebas

| Prueba | Cubre | Ubicación |
| --- | --- | --- |
| gives the result as WebVTT, SubRip, text and JSON with the words when they were asked for | S1, flujo principal, A1, A2 | `tests/integration/transcriptions.spec.ts:99` |
| keeps the stretches the engine left out for review and gives them in the result and in the event | S2, A3, RN-022 | `tests/integration/transcriptions.spec.ts:159` |
| gives an empty review when nothing was left out, also from an engine that does not report it | S3, A3 | `tests/integration/transcriptions.spec.ts:185` |
| answers 409 for a result not ready yet and 410 for one past its retention | S4, E4, E5, RN-008 | `tests/integration/transcriptions.spec.ts:637` |
| gives no result for a canceled transcription, and keeps it canceled when asked to cancel again | S5, E4 | `tests/integration/api-edges.spec.ts:132` |
| writes WebVTT with escaped text and language spans | S6, A1 | `tests/unit/domain.spec.ts:64` |
| writes SubRip and plain text | S7, A2 | `tests/unit/domain.spec.ts:68` |
| cuts a result too large for one event into ordered parts that join back into the whole | S8 | `tests/integration/transcriptions.spec.ts:650` |
| muestra a cada solicitante solo lo suyo, con la misma búsqueda que usa el resultado | E3 | `tests/integration/transcriptions.spec.ts:607` |
| la protección de las rutas de la API: `401` y `429` | E1 | `tests/integration/rate-limits.spec.ts:51` |
| Sin prueba automática de `words=true` sin marcas de palabra, de `read_all` sobre el resultado ni de una consulta no válida | A4, A5, E2 | — |
