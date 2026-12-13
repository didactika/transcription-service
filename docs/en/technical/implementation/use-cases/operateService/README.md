---
id: UC-008
name: operateService
title: Operate the service
status: draft
origin: code
sourceOfTruth: code
---

# UC-008 Operate the service — implementation

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | [Requirements](../../../requirements/use-cases/operateService/README.md) | [Analysis](../../../analysis/use-cases/operateService/README.md) | [Design](../../../design/use-cases/operateService/README.md) | **Implementation** | [Tests](../../../implementation/use-cases/operateService/README.md#tests) |

Design: [README](../../../design/use-cases/operateService/README.md)

## Code

| Element | Kind | Location | Verified |
| --- | --- | --- | --- |
| `OperationsController` | controller | `src/modules/operations/operations.controller.ts:10` | yes |
| `OperationsService` | service | `src/modules/operations/operations.service.ts:13` | yes |
| `EngineInfoController.capacity` | controller | `src/modules/requests/engine-info.controller.ts:37` | yes |
| `ServiceWorker` | worker | `src/modules/worker/service.worker.ts:48` | yes |
| `RetentionRunner` | runner | `src/modules/worker/runners/retention.runner.ts:17` | yes |
| `ProcessQueueService` | queue | `src/modules/queue/process-queue.service.ts:24` | yes |

## Tests

| Test | Covers | Location |
| --- | --- | --- |
| removes what passed its retention, in every target | main flow, RN-008 | `tests/integration/worker.spec.ts:27` |
| fails the request and publishes notification_generated when one of its jobs ends in FAILED | RN-012 | `tests/integration/worker.spec.ts:60` |
| gives up on a job that keeps asking to be tried again once it reaches the attempt ceiling | RN-012 | `tests/integration/worker.spec.ts:89` |
| writes every call to the engine with its duration | main flow | `tests/integration/transcriptions.spec.ts:326` |
| has every route of the service and no route the service lacks | contract | `tests/contract/openapi.spec.ts:99` |
