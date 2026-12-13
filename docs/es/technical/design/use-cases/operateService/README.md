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
| `EngineInfoController.capacity` | ruta HTTP | `src/modules/requests/engine-info.controller.ts` |
| `ServiceWorker` | worker | `src/modules/worker/service.worker.ts` |
| `RetentionRunner` | ejecutor | `src/modules/worker/runners/retention.runner.ts` |

## Secuencia

![Secuencia](./sequence.svg)

## Contratos

| Operación | Entrada | Salida | Errores |
| --- | --- | --- | --- |
| `GET /health/live`, `GET /health/ready` |  | `200` o `503` |  |
| `GET /v1/operations/queue` |  | `200` trabajos por tipo y estado | `401`, `403` |
| `GET /v1/operations/metrics` | `Accept` | `200` JSON o texto de Prometheus | `401`, `403` |
| `GET /v1/operations/engine` |  | `200` capacidad del motor | `401`, `403`, `503` |
| `<namespace>.notification_generated` |  | `notification` (`kind`, `severity`, `details`) |  |

## Datos que toca

| Tabla o entidad | Operación |
| --- | --- |
| `operations.process_queue` | lee, inserta `RETENTION_CLEANUP`, borra |
| `operations.webservice_log`, `audit_log`, `deleted_record` | lee, borra |
| `transcription.request`, `transcript` | borra lo que superó su retención |
| `resilientmq.*` | borra lo que superó su retención |
