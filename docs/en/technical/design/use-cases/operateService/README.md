---
id: UC-008
name: operateService
title: Operate the service
status: draft
origin: code
sourceOfTruth: code
---

# UC-008 Operate the service — design realization

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | [Requirements](../../../requirements/use-cases/operateService/README.md) | [Analysis](../../../analysis/use-cases/operateService/README.md) | **Design** | [Implementation](../../../implementation/use-cases/operateService/README.md) | [Tests](../../../implementation/use-cases/operateService/README.md#tests) |

Analysis: [README](../../../analysis/use-cases/operateService/README.md)

## Elements

| Design element | Kind | Code target |
| --- | --- | --- |
| `OperationsController`, `OperationsService` | HTTP route, service | `src/modules/operations/` |
| `EngineInfoController.capacity` | HTTP route | `src/modules/requests/engine-info.controller.ts` |
| `ServiceWorker` | worker | `src/modules/worker/service.worker.ts` |
| `RetentionRunner` | job runner | `src/modules/worker/runners/retention.runner.ts` |

## Sequence

![Sequence](./sequence.svg)

## Contracts

| Operation | Input | Output | Errors |
| --- | --- | --- | --- |
| `GET /health/live`, `GET /health/ready` |  | `200` or `503` |  |
| `GET /v1/operations/queue` |  | `200` jobs by type and status | `401`, `403` |
| `GET /v1/operations/metrics` | `Accept` | `200` JSON or Prometheus text | `401`, `403` |
| `GET /v1/operations/engine` |  | `200` capacity of the engine | `401`, `403`, `503` |
| `<namespace>.notification_generated` |  | `notification` (`kind`: `transcription_job_failed`, `engine_unauthorized`, `engine_unavailable`; `severity`, `details`) |  |

## Data touched

| Table or entity | Operation |
| --- | --- |
| `operations.process_queue` | read, insert `RETENTION_CLEANUP`, delete |
| `operations.engine_call`, `audit_log` | read, delete |
| `transcription.request`, `transcript` | delete past retention |
| `transcription.request_tombstone` | insert for each request deleted, delete after `RETENTION_TOMBSTONE_DAYS` |
| `resilientmq.*` | delete past retention |
