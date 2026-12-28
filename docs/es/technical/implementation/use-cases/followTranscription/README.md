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
| `TranscriptionsController.get` | controlador | `src/modules/requests/transcriptions.controller.ts:77` | sí |
| `TranscriptionsController.list` | controlador | `src/modules/requests/transcriptions.controller.ts:64` | sí |
| `RequestsService.get` | servicio | `src/modules/requests/requests.service.ts:182` | sí |
| `RequestsService.list` | servicio | `src/modules/requests/requests.service.ts:198` | sí |
| `RequestsService.visible` | servicio | `src/modules/requests/requests.service.ts:338` | sí |
| `TranscriptionListQuerySchema` | esquema | `src/modules/requests/request.schemas.ts:126` | sí |
| `TranscriptionCursorSchema` | esquema | `src/modules/requests/request.schemas.ts:132` | sí |
| `PageQuerySchema` | esquema | `src/shared/http/page-query.schema.ts:13` | sí |
| `RequestViews.transcription` | vista | `src/modules/requests/request.views.ts:16` | sí |

## Pruebas

| Prueba | Cubre | Ubicación |
| --- | --- | --- |
| tells at every step what the request is doing and what it waits for | S1, flujo principal | `tests/integration/request-lifecycle.spec.ts:59` |
| lists by status and by reference, page by page, and shows each requester only its own | S2, E4, E5, RN-007, A2 | `tests/integration/transcriptions.spec.ts:607` |
| counts a list walked by cursor once, on its first page | S3, paso 5 | `tests/integration/request-lifecycle.spec.ts:272` |
| writes and reads cursors and refuses foreign ones | S4, E6 | `tests/unit/shared.spec.ts:58` |
| lets transcriptions:read_all read the transcriptions of others, never cancel them nor take their request.uuid | S5, A1 | `tests/integration/api-edges.spec.ts:117` |
| writes a page by number with its summary and every link, keeping the filters | S6 | `tests/unit/hal-pages.spec.ts:9` |
| writes a page by cursor with the next cursor and only self and next | S6 | `tests/unit/hal-pages.spec.ts:29` |
| answers every operation as the contract describes | S7 | `tests/contract/openapi.spec.ts:51` |
| la protección de las rutas de la API: `401` y `429` | E1, E2 | `tests/integration/rate-limits.spec.ts:51` |
| Sin prueba automática de un `uuid` que no lo es | E3 | — |
