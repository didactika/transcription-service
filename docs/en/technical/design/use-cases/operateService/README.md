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
| `EngineInfoController.capacity`, `EngineScheduling.view` | HTTP route | `src/modules/requests/engine-info.controller.ts`, `src/modules/engine/engine-scheduling.ts` |
| `ServiceWorker.saveResult`, `onIdle` | worker | `src/modules/worker/service.worker.ts` |
| `RetentionRunner` | job runner | `src/modules/worker/runners/retention.runner.ts` |
| `MediaRequests.sweep` | media | `src/modules/transcription/media-requests.ts` |
| `EngineAlerts` | alerts | `src/modules/transcription/engine-alerts.ts` |
| Counters of the engine (`Counters`, `/metrics`) | engine | `engine/speech_engine/engine.py`, `server.py` |

## Sequence

### What the operator reads

![What the operator reads](./sequence.svg)

### What the worker does on its own

![What the worker does on its own](./sequence-background.svg)

## Contracts

| Operation | Input | Output | Errors |
| --- | --- | --- | --- |
| `GET /health/live`, `GET /health/ready` |  | `200`, or `503` when the database does not answer |  |
| `GET /v1/operations/queue` |  | `200` jobs pending, processing, retrying and failed by type, with the oldest pending | `401`, `403`, `429` |
| `GET /v1/operations/metrics` | `Accept` | `200` JSON or Prometheus text: messages, queue, calls to the engine of the last hour | `401`, `403`, `429` |
| `GET /v1/operations/engine` |  | `200` capacity of the engine and `scheduling` | `401`, `403`, `429`, `503 engine_unavailable` |
| `GET /metrics` of the engine | engine token | Prometheus text: `speech_engine_*` counters, among them `speech_engine_loops_found_total`, `speech_engine_loops_recovered_total`, `speech_engine_loops_cut_total` | `401` |
| `<namespace>.notification_generated` |  | `notification` (`kind`: `transcription_job_failed`, `engine_unauthorized`, `engine_unavailable`; `severity`, `details_version`, `details`) |  |

## Data touched

| Table or entity | Operation |
| --- | --- |
| `operations.process_queue` | read, insert `RETENTION_CLEANUP`, delete finished and failed jobs |
| `operations.engine_call`, `audit_log` | read, delete |
| `transcription.request`, `transcript` | read; delete past retention; requests failed by the sweep or a failed job |
| `transcription.request_tombstone` | insert for each request deleted, delete after `RETENTION_TOMBSTONE_DAYS` |
| `resilientmq.*` | read the metrics; delete past retention |
