---
id: UC-004
name: followTranscription
title: Seguir las transcripciones
status: draft
origin: code
sourceOfTruth: code
---

# UC-004 Seguir las transcripciones — realización de diseño

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | [Requisitos](../../../requirements/use-cases/followTranscription/README.md) | [Análisis](../../../analysis/use-cases/followTranscription/README.md) | **Diseño** | [Implementación](../../../implementation/use-cases/followTranscription/README.md) | [Pruebas](../../../implementation/use-cases/followTranscription/README.md#pruebas) |

Análisis: [README](../../../analysis/use-cases/followTranscription/README.md)

## Elementos

| Elemento de diseño | Tipo | Destino en el código |
| --- | --- | --- |
| `TranscriptionsController.get`, `list` | ruta HTTP | `src/modules/requests/transcriptions.controller.ts` |
| `RequestsService.get`, `list`, `visible` | servicio | `src/modules/requests/requests.service.ts` |
| `TranscriptionListQuerySchema`, `TranscriptionCursorSchema`, `PageQuerySchema` | esquema | `src/modules/requests/request.schemas.ts`, `src/shared/http/page-query.schema.ts` |
| `CursorUtils`, `HalPages` | paginación | `src/shared/utils/cursor.utils.ts`, `src/shared/http/hal-pages.ts` |
| `RequestViews.transcription` | vista | `src/modules/requests/request.views.ts` |

## Secuencia

![Secuencia](./sequence.svg)

## Contratos

| Operación | Entrada | Salida | Errores |
| --- | --- | --- | --- |
| `GET /v1/transcriptions/{uuid}` | uuid | `200` la solicitud: `status`, `stage`, `waiting_for`, `media`, `options`, `languages`, `windows`, `failure`, `history`, tiempos | `400`, `401`, `403`, `404 not_found`, `429` |
| `GET /v1/transcriptions` | `status`, `reference`, `page`, `limit` (de 1 a 200, 50 por defecto), `cursor` | `200` HAL: `data`, `pagination`, `_links` | `400 invalid_request` (consulta, `page` y `cursor` a la vez, cursor ajeno), `401`, `403`, `429` |

## Datos que toca

| Tabla o entidad | Operación |
| --- | --- |
| `transcription.request` | lee |
