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
| `OperationsService` | service | `src/modules/operations/operations.service.ts:20` | yes |
| `EngineInfoController.capacity` | controller | `src/modules/requests/engine-info.controller.ts:43` | yes |
| `EngineScheduling.view` | scheduling | `src/modules/engine/engine-scheduling.ts:52` | yes |
| `ServiceWorker.saveResult` | worker | `src/modules/worker/service.worker.ts:141` | yes |
| `ServiceWorker.onIdle` | worker | `src/modules/worker/service.worker.ts:323` | yes |
| `RetentionRunner` | runner | `src/modules/worker/runners/retention.runner.ts:20` | yes |
| `MediaRequests.sweep` | media | `src/modules/transcription/media-requests.ts:95` | yes |
| `EngineAlerts` | alerts | `src/modules/transcription/engine-alerts.ts:16` | yes |
| `ProcessQueueService` | queue | `src/modules/queue/process-queue.service.ts:25` | yes |
| Counters and `/metrics` of the engine | engine | `engine/speech_engine/engine.py:22`, `engine/speech_engine/server.py:157` | yes |

## Tests

| Test | Covers | Location |
| --- | --- | --- |
| counts the queue without the finished jobs, and reads it once every few seconds | S1, step 2 | `tests/integration/request-lifecycle.spec.ts:286` |
| writes every call to the engine with its duration | S2, step 3 | `tests/integration/transcriptions.spec.ts:685` |
| shows the limits and the requests at each step with the capacity of the engine | S3, step 4 | `tests/integration/window-scheduling.spec.ts:134` |
| tells the languages it transcribes and the capacity of the engine | S3, step 4 | `tests/integration/transcriptions.spec.ts:675` |
| the metrics count repetition loops found, recovered and cut | S4, step 5, A4 | `engine/tests/test_server.py:266` |
| removes what passed its retention, in every target | S5, step 6, RN-008 | `tests/integration/worker.spec.ts:27` |
| keeps a tombstone of a request past its retention, so that its request.uuid transcribes nothing again | S6, step 6 | `tests/integration/request-lifecycle.spec.ts:154` |
| asks again for a medium not given in time, and fails the request after the last question | S7, step 7 | `tests/integration/transcriptions.spec.ts:357` |
| queues again the plan of a queued request that has no plan, with its medium or without it | S8, step 7 | `tests/integration/transcriptions.spec.ts:405` |
| fails the request and publishes notification_generated when one of its jobs ends in FAILED | S9, A1, RN-012 | `tests/integration/worker.spec.ts:61` |
| gives up on a job that keeps asking to be tried again once it reaches the attempt ceiling | S10, A1 | `tests/integration/worker.spec.ts:94` |
| only raises the alert when a job that belongs to no request fails | S11, A2 | `tests/integration/worker.spec.ts:85` |
| waits for an operator, and raises an alert, when the engine refuses the token | S12, A3 | `tests/unit/requests.spec.ts:129` |
| waits while the engine is not there, keeping when this job first found it away, and alerts past the grace | S12, A3 | `tests/unit/requests.spec.ts:136` |
| answers 429 as the problem the contract lists, and never limits the health checks | S13, E2 | `tests/integration/rate-limits.spec.ts:51` |
| has every route of the service and no route the service lacks | S14 | `tests/contract/openapi.spec.ts:110` |
| No automated test of `503` for health or for the engine capacity | E1, E3 | — |
| health is open and everything else needs the token | E4 | `engine/tests/test_server.py:54` |
