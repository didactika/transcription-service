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
| `OperationsService` | servicio | `src/modules/operations/operations.service.ts:13` | sí |
| `EngineInfoController.capacity` | controlador | `src/modules/requests/engine-info.controller.ts:37` | sí |
| `ServiceWorker` | worker | `src/modules/worker/service.worker.ts:48` | sí |
| `RetentionRunner` | ejecutor | `src/modules/worker/runners/retention.runner.ts:17` | sí |
| `ProcessQueueService` | cola | `src/modules/queue/process-queue.service.ts:24` | sí |

## Pruebas

| Prueba | Cubre | Ubicación |
| --- | --- | --- |
| removes what passed its retention, in every target | flujo principal, RN-008 | `tests/integration/worker.spec.ts:27` |
| fails the request and publishes notification_generated when one of its jobs ends in FAILED | RN-012 | `tests/integration/worker.spec.ts:60` |
| gives up on a job that keeps asking to be tried again once it reaches the attempt ceiling | RN-012 | `tests/integration/worker.spec.ts:89` |
| writes every call to the engine with its duration | flujo principal | `tests/integration/transcriptions.spec.ts:326` |
| has every route of the service and no route the service lacks | contrato | `tests/contract/openapi.spec.ts:99` |
