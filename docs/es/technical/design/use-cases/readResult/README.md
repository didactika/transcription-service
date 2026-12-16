---
id: UC-005
name: readResult
title: Leer un resultado
status: draft
origin: code
sourceOfTruth: code
---

# UC-005 Leer un resultado — realización de diseño

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | [Requisitos](../../../requirements/use-cases/readResult/README.md) | [Análisis](../../../analysis/use-cases/readResult/README.md) | **Diseño** | [Implementación](../../../implementation/use-cases/readResult/README.md) | [Pruebas](../../../implementation/use-cases/readResult/README.md#pruebas) |

Análisis: [README](../../../analysis/use-cases/readResult/README.md)

## Elementos

| Elemento de diseño | Tipo | Destino en el código |
| --- | --- | --- |
| `TranscriptionsController.result` | ruta HTTP | `src/modules/requests/transcriptions.controller.ts` |
| `ResultQuerySchema` | esquema | `src/modules/requests/request.schemas.ts` |
| `RequestsService.result`, `visible` | servicio | `src/modules/requests/requests.service.ts` |
| `RequestViews.result` | vista | `src/modules/requests/request.views.ts` |
| `SubtitleFormats`, `TranscriptParts.canonical` | formatos | `src/modules/assembly/subtitle-formats.ts`, `transcript-parts.ts` |

## Secuencia

![Secuencia](./sequence.svg)

## Contratos

| Operación | Entrada | Salida | Errores |
| --- | --- | --- | --- |
| `GET /v1/transcriptions/{uuid}/result` | `format` (`json`, `vtt`, `srt`, `text`), `words` (`true`, `false`) | `200` el resultado; en JSON `request`, `transcript` (`language`, `languages`, `duration_seconds`, `segment_count`, `sha256`, `bytes`, `review`, `segments`, `words` con `words=true`), `metrics` (`compute_ms`, `models`), `expires_at` | `400`, `401`, `403`, `404 not_found`, `409 result_not_ready`, `410 result_expired`, `429` |

## Datos que toca

| Tabla o entidad | Operación |
| --- | --- |
| `transcription.request` | lee |
| `transcription.transcript` | lee, `review` incluido |
