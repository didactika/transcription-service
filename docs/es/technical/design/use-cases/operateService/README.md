---
id: UC-008
name: operateService
title: Operar el servicio
status: draft
origin: code
sourceOfTruth: code
---

# UC-008 Operar el servicio — realización de diseño

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | [Requisitos](../../../requirements/use-cases/operateService/README.md) | [Análisis](../../../analysis/use-cases/operateService/README.md) | **Diseño** | [Implementación](../../../implementation/use-cases/operateService/README.md) | [Pruebas](../../../implementation/use-cases/operateService/README.md#pruebas) |

Análisis: [README](../../../analysis/use-cases/operateService/README.md)

## Elementos

| Elemento de diseño | Tipo | Destino en el código |
| --- | --- | --- |
| `OperationsController`, `OperationsService` | ruta HTTP, servicio | `src/modules/operations/` |
| `EngineInfoController.capacity`, `EngineScheduling.view` | ruta HTTP | `src/modules/requests/engine-info.controller.ts`, `src/modules/engine/engine-scheduling.ts` |
| `ServiceWorker.saveResult`, `onIdle` | worker | `src/modules/worker/service.worker.ts` |
| `RetentionRunner` | ejecutor | `src/modules/worker/runners/retention.runner.ts` |
| `MediaRequests.sweep` | medios | `src/modules/transcription/media-requests.ts` |
| `EngineAlerts` | alertas | `src/modules/transcription/engine-alerts.ts` |
| Contadores del motor (`Counters`, `/metrics`) | motor | `engine/speech_engine/engine.py`, `server.py` |

## Secuencia

### Lo que consulta el operador

![Lo que consulta el operador](./sequence.svg)

### Lo que hace el worker por su cuenta

![Lo que hace el worker por su cuenta](./sequence-background.svg)

## Contratos

| Operación | Entrada | Salida | Errores |
| --- | --- | --- | --- |
| `GET /health/live`, `GET /health/ready` |  | `200`, o `503` cuando la base de datos no responde |  |
| `GET /v1/operations/queue` |  | `200` trabajos pendientes, en proceso, en reintento y fallidos por tipo, con el pendiente más antiguo | `401`, `403`, `429` |
| `GET /v1/operations/metrics` | `Accept` | `200` JSON o texto de Prometheus: mensajes, cola, llamadas al motor de la última hora | `401`, `403`, `429` |
| `GET /v1/operations/engine` |  | `200` capacidad del motor y `scheduling` | `401`, `403`, `429`, `503 engine_unavailable` |
| `GET /metrics` del motor | token del motor | texto de Prometheus: contadores `speech_engine_*`, entre ellos `speech_engine_loops_found_total`, `speech_engine_loops_recovered_total`, `speech_engine_loops_cut_total` | `401` |
| `<namespace>.notification_generated` |  | `notification` (`kind`: `transcription_job_failed`, `engine_unauthorized`, `engine_unavailable`; `severity`, `details_version`, `details`) |  |

## Datos que toca

| Tabla o entidad | Operación |
| --- | --- |
| `operations.process_queue` | lee, inserta `RETENTION_CLEANUP`, borra los trabajos terminados y fallidos |
| `operations.engine_call`, `audit_log` | lee, borra |
| `transcription.request`, `transcript` | lee; borra lo pasado de retención; solicitudes que hacen fallar el barrido o un trabajo fallido |
| `transcription.request_tombstone` | inserta una por cada solicitud borrada, borra tras `RETENTION_TOMBSTONE_DAYS` |
| `resilientmq.*` | lee las métricas; borra lo pasado de retención |
