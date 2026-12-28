---
id: UC-003
name: transcribeMedium
title: Transcribir un medio
status: draft
origin: code
sourceOfTruth: code
---

# UC-003 Transcribir un medio — realización de diseño

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | [Requisitos](../../../requirements/use-cases/transcribeMedium/README.md) | [Análisis](../../../analysis/use-cases/transcribeMedium/README.md) | **Diseño** | [Implementación](../../../implementation/use-cases/transcribeMedium/README.md) | [Pruebas](../../../implementation/use-cases/transcribeMedium/README.md#pruebas) |

Análisis: [README](../../../analysis/use-cases/transcribeMedium/README.md)

## Elementos

| Elemento de diseño | Tipo | Destino en el código |
| --- | --- | --- |
| `ServiceWorker.planCondition`, `windowCondition`, `EngineScheduling` | worker | `src/modules/worker/service.worker.ts`, `src/modules/engine/engine-scheduling.ts` |
| `PlanRunner` | ejecutor | `src/modules/transcription/plan.runner.ts` |
| `MediaRequests` | medios | `src/modules/transcription/media-requests.ts` |
| `WindowPlanner` | dominio | `src/modules/planning/window-planner.ts` |
| `WindowRunner`, `EngineOutcomes`, `EngineAlerts` | ejecutor, servicio | `src/modules/transcription/window.runner.ts`, `engine-outcomes.ts`, `engine-alerts.ts` |
| `RequestLedger`, `FailureSides`, `SkipReasons` | registro | `src/modules/requests/request-ledger.ts`, `failure-sides.ts`, `src/modules/transcription/skip-reasons.ts` |
| `AssemblyRunner`, `SegmentBuilder`, `TranscriptParts` | ejecutor, dominio | `src/modules/transcription/assembly.runner.ts`, `src/modules/assembly/` |
| `MediaReleaseRunner` | ejecutor | `src/modules/transcription/media-release.runner.ts` |
| `EngineClient` | cliente | `src/modules/engine/engine.client.ts` |
| `EngineCallOptions.of` (las opciones que llevan las llamadas: solo las indicadas) | opciones | `src/modules/engine/engine-call-options.ts` |
| `Catalogue.check` (opciones que un modelo no admite: `422 option_unsupported`) | motor | `engine/speech_engine/catalogue.py` |
| `SpeechEngine.prepare`, `transcribe`, `_without_loops` | motor | `engine/speech_engine/engine.py` |
| `find_loops`, `split_point`, `without` | motor | `engine/speech_engine/loops.py` |
| `media`, `vad`, `regions`, `catalogue`, `models`, `capacity`, `admission`, `server` | motor | `engine/speech_engine/` |

## Secuencia

### La planificación

![La planificación](./sequence.svg)

### Las ventanas

![Las ventanas](./sequence-windows.svg)

### El ensamblado

![El ensamblado](./sequence-assembly.svg)

## Contratos

| Operación | Entrada | Salida | Errores |
| --- | --- | --- | --- |
| `POST /engine/v1/media` | `url`, `languages` | `media_id`, `duration_ms`, `speech_ms`, regiones con su idioma, idiomas con su proporción | `400 invalid_request`; un `4xx` con el código del medio (`media_host_not_allowed`, `media_access_denied`, `media_unsupported`, `media_too_long`, `media_unreachable`); `401` token rechazado; `429 engine_full`; `499 client_gone` cuando quien llamó colgó; `500 engine_error` |
| `POST /engine/v1/media/{id}/windows` | `regions` de una ventana: `start_ms`, `end_ms`, `language` | `words` con tiempos desde el inicio del medio, `models` (modelo de cada idioma), `review`: `[{start_ms, end_ms, reason: "repetition"}]` para los tramos dejados fuera tras un bucle de repetición, `[]` cuando no hay ninguno | `400 invalid_request`, `401` token rechazado, `404 media_not_found`, `422 language_unsupported`, `429 engine_full`, `499 client_gone`, `500 engine_error` |
| `DELETE /engine/v1/media/{id}` |  | `204` | `401` |
| `GET /metrics` del motor |  | `speech_engine_loops_found_total`, `speech_engine_loops_recovered_total`, `speech_engine_loops_cut_total` y los demás contadores | `401` |
| `<namespace>.media_requested`, `language_detected`, `transcription_started`, `transcription_completed`, `transcription_failed`, `notification_generated` | ver [UC-002](../orderTranscription/README.md) |  |  |

## Datos que toca

| Tabla o entidad | Operación |
| --- | --- |
| `transcription.request` | actualiza estado, `stage`, `waiting_for`, historial, contadores de medios y avance; la dirección se olvida al final |
| `transcription.media_window` | inserta `PENDING`; actualiza a `RUNNING`, de vuelta a `PENDING`, `DONE` con `words`, `models` y `review`; borra al final |
| `transcription.transcript` | inserta con `segments`, `words`, `sha256`, `bytes`, `review`, `models`, `compute_ms`, `expires_at` |
| `operations.process_queue` | inserta y actualiza `TRANSCRIPTION_PLAN`, `TRANSCRIPTION_WINDOW`, `TRANSCRIPTION_ASSEMBLY`, `MEDIA_RELEASE`; omite los de una solicitud que terminó |
| `operations.engine_call` | una fila por llamada al motor: `started` justo antes de enviarla, después `completed`, `retrying` o `failed`; se restaura cuando la respuesta no es un intento |
| `resilientmq.outbox_events` | inserta eventos |
| Caché del motor | el audio del medio, que se borra al liberarlo o pasado `ENGINE_CACHE_TTL_SECONDS` |
