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
| `OperationsService` | service | `src/modules/operations/operations.service.ts:19` | yes |
| `EngineInfoController.capacity` | controller | `src/modules/requests/engine-info.controller.ts:37` | yes |
| `ServiceWorker` | worker | `src/modules/worker/service.worker.ts:56` | yes |
| `RetentionRunner` | runner | `src/modules/worker/runners/retention.runner.ts:20` | yes |
| `ProcessQueueService` | queue | `src/modules/queue/process-queue.service.ts:25` | yes |

## Tests

| Test | Covers | Location |
| --- | --- | --- |
| removes what passed its retention, in every target | main flow, RN-008 | `tests/integration/worker.spec.ts:27` |
| fails the request and publishes notification_generated when one of its jobs ends in FAILED | RN-012 | `tests/integration/worker.spec.ts:58` |
| gives up on a job that keeps asking to be tried again once it reaches the attempt ceiling | RN-012 | `tests/integration/worker.spec.ts:91` |
| writes every call to the engine with its duration | main flow | `tests/integration/transcriptions.spec.ts:642` |
| has every route of the service and no route the service lacks | contract | `tests/contract/openapi.spec.ts:107` |
| counts the queue without the finished jobs, and reads it once every few seconds | main flow | `tests/integration/request-lifecycle.spec.ts:250` |
| keeps a tombstone of a request past its retention, so that its request.uuid transcribes nothing again | main flow | `tests/integration/request-lifecycle.spec.ts:153` |
| waits for an operator, and raises an alert, when the engine refuses the token | A3 | `tests/unit/requests.spec.ts:94` |
| waits while the engine is not there, keeping when this job first found it away, and alerts past the grace | A3 | `tests/unit/requests.spec.ts:101` |
