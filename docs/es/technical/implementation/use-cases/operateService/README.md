---
id: UC-008
name: operateService
title: Operar el servicio
status: draft
origin: code
sourceOfTruth: code
---

# UC-008 Operar el servicio — implementación

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | [Requisitos](../../../requirements/use-cases/operateService/README.md) | [Análisis](../../../analysis/use-cases/operateService/README.md) | [Diseño](../../../design/use-cases/operateService/README.md) | **Implementación** | [Pruebas](../../../implementation/use-cases/operateService/README.md#pruebas) |

Diseño: [README](../../../design/use-cases/operateService/README.md)

## Código

| Elemento | Tipo | Ubicación | Verificado |
| --- | --- | --- | --- |
| `OperationsController` | controlador | `src/modules/operations/operations.controller.ts:10` | sí |
| `OperationsService` | servicio | `src/modules/operations/operations.service.ts:19` | sí |
| `EngineInfoController.capacity` | controlador | `src/modules/requests/engine-info.controller.ts:37` | sí |
| `ServiceWorker` | worker | `src/modules/worker/service.worker.ts:56` | sí |
| `RetentionRunner` | ejecutor | `src/modules/worker/runners/retention.runner.ts:20` | sí |
| `ProcessQueueService` | cola | `src/modules/queue/process-queue.service.ts:25` | sí |

## Pruebas

| Prueba | Cubre | Ubicación |
| --- | --- | --- |
| removes what passed its retention, in every target | flujo principal, RN-008 | `tests/integration/worker.spec.ts:27` |
| fails the request and publishes notification_generated when one of its jobs ends in FAILED | RN-012 | `tests/integration/worker.spec.ts:58` |
| gives up on a job that keeps asking to be tried again once it reaches the attempt ceiling | RN-012 | `tests/integration/worker.spec.ts:91` |
| writes every call to the engine with its duration | flujo principal | `tests/integration/transcriptions.spec.ts:642` |
| has every route of the service and no route the service lacks | contrato | `tests/contract/openapi.spec.ts:107` |
| counts the queue without the finished jobs, and reads it once every few seconds | flujo principal | `tests/integration/request-lifecycle.spec.ts:250` |
| keeps a tombstone of a request past its retention, so that its request.uuid transcribes nothing again | flujo principal | `tests/integration/request-lifecycle.spec.ts:153` |
| waits for an operator, and raises an alert, when the engine refuses the token | A3 | `tests/unit/requests.spec.ts:94` |
| waits while the engine is not there, keeping when this job first found it away, and alerts past the grace | A3 | `tests/unit/requests.spec.ts:101` |
