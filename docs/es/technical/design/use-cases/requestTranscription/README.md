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
| `AuthGuard`, `RequestLimiter`, `@RequireScope("transcriptions:write")` | seguridad | `src/modules/auth/auth.guard.ts`, `request-limiter.ts` |
| `TranscriptionBodySchema` | esquema | `src/modules/requests/request.schemas.ts` |
| `RequestsService.submit`, `store`, `repeated` | servicio | `src/modules/requests/requests.service.ts` |
| `MediaAddress.check` | validación | `src/modules/requests/media-address.ts` |
| `OptionsCheck.verify` | validación | `src/modules/requests/options-check.ts` |
| `EngineClient.checkOptions` | cliente | `src/modules/engine/engine.client.ts` |
| `Catalogue.check` (`POST /engine/v1/options`) | motor | `engine/speech_engine/catalogue.py` |
| `RequestLedger.open` | registro | `src/modules/requests/request-ledger.ts` |
| `QueuePriority.plan` | orden de la cola | `src/modules/requests/queue-priority.ts` |
| `AuditService.record` | auditoría | `src/modules/audit/audit.service.ts` |
| `RequestViews.transcription` | vista | `src/modules/requests/request.views.ts` |

## Secuencia

### Comprobación de la petición

![Comprobación de la petición](./sequence.svg)

### Guardado

![Guardado](./sequence-store.svg)

## Contratos

| Operación | Entrada | Salida | Errores |
| --- | --- | --- | --- |
| `POST /v1/transcriptions` | `request` (`uuid`, `reference`, `priority`), `media` (`url`, `content_type`, `duration_seconds`), `options` (`languages`, `word_timestamps`, `segmentation`, `transcript_mode`, `region_max_seconds`) | `201` nueva o `200` repetida, con la solicitud | `400 invalid_request` esquema, `401 unauthorized`, `403 insufficient_scope`, `409 request_uuid_taken` o `request_uuid_expired`, `413 payload_too_large`, `415 unsupported_media_type`, `422 media_host_not_allowed`, `422 option_unsupported` con `allowed`, `429 rate_limited` |

## Datos que toca

| Tabla o entidad | Operación |
| --- | --- |
| `transcription.request` | lee; inserta `QUEUED`, `waiting_for` `pipeline`, historial `queued` |
| `transcription.request_tombstone` | lee, para rechazar un `request.uuid` pasado su retención |
| `operations.process_queue` | inserta `TRANSCRIPTION_PLAN`, con la prioridad de `QueuePriority.plan` |
| `operations.audit_log` | inserta `request_transcription` (por lotes, después de la respuesta) |
