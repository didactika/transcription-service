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
| `RequestViews` | vista | `src/modules/requests/request.views.ts` |

## Secuencia

![Secuencia](./sequence.svg)

## Contratos

| Operación | Entrada | Salida | Errores |
| --- | --- | --- | --- |
| `GET /v1/transcriptions/{uuid}` | uuid | `200` la solicitud | `401`, `403`, `404` |
| `GET /v1/transcriptions` | `status`, `reference`, `page`, `limit`, `cursor` | `200` HAL: `data`, `pagination`, `_links` | `400`, `401`, `403` |

## Datos que toca

| Tabla o entidad | Operación |
| --- | --- |
| `transcription.request` | lee |
