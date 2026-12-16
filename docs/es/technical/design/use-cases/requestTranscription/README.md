---
id: UC-001
name: requestTranscription
title: Pedir una transcripción
status: draft
origin: code
sourceOfTruth: code
---

# UC-001 Pedir una transcripción — realización de diseño

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | [Requisitos](../../../requirements/use-cases/requestTranscription/README.md) | [Análisis](../../../analysis/use-cases/requestTranscription/README.md) | **Diseño** | [Implementación](../../../implementation/use-cases/requestTranscription/README.md) | [Pruebas](../../../implementation/use-cases/requestTranscription/README.md#pruebas) |

Análisis: [README](../../../analysis/use-cases/requestTranscription/README.md)

## Elementos

| Elemento de diseño | Tipo | Destino en el código |
| --- | --- | --- |
| `TranscriptionsController.create` | ruta HTTP | `src/modules/requests/transcriptions.controller.ts` |
| `RequestsService.submit`, `store` | servicio | `src/modules/requests/requests.service.ts` |
| `MediaAddress.check` | validación | `src/modules/requests/media-address.ts` |
| `TranscriptionBodySchema` | esquema | `src/modules/requests/request.schemas.ts` |
| `AuthGuard` con `@RequireScope("transcriptions:write")` | seguridad | `src/modules/auth/auth.guard.ts` |

## Secuencia

![Secuencia](./sequence.svg)

## Contratos

| Operación | Entrada | Salida | Errores |
| --- | --- | --- | --- |
| `POST /v1/transcriptions` | `request` (`uuid`, `reference`, `priority`), `media` (`url`, `content_type`, `duration_seconds`), `options` (`languages`, `word_timestamps`, `segmentation`) | `201` nueva o `200` repetida, con la solicitud | `400` esquema, `401`, `403` permiso, `409 request_uuid_taken` o `request_uuid_expired`, `422 media_host_not_allowed` |

## Datos que toca

| Tabla o entidad | Operación |
| --- | --- |
| `transcription.request` | inserta o lee |
| `operations.process_queue` | inserta `TRANSCRIPTION_PLAN` |
| `operations.audit_log` | inserta |
