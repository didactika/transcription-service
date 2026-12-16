---
id: UC-008
name: operateService
title: Operate the service
actor: Operator
package: Operations
status: draft
origin: code
sourceOfTruth: code
requirement: RF-010, RF-011
includes: 
extends: 
---

# UC-008 Operate the service

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | **Requirements** | [Analysis](../../../analysis/use-cases/operateService/README.md) | [Design](../../../design/use-cases/operateService/README.md) | [Implementation](../../../implementation/use-cases/operateService/README.md) | [Tests](../../../implementation/use-cases/operateService/README.md#tests) |

## Use-case information

| Field | Value |
| --- | --- |
| Actor | Operator |
| Package | Operations |
| Goal | Watch the queue, the engine and the health, and keep data within its retention. |
| Type | Primary, supporting |
| Level | User goal |
| Requirement | RF-010, RF-011 |
| Domain entities | Job, Call log, Request, Transcript |

## Context

Whoever runs the service checks that it is alive and ready, how much work is waiting and how long it takes, and how full the engine is. The service deletes old data by itself and raises an alert when work fails for good.

## Preconditions

- For the operations routes, a credential with `operations:read`. The health routes are open.

## Postconditions

- Success: The operator has the figures; old data is deleted; failed work is reported.
- Failure: A database that does not answer makes `/health/ready` answer `503`.

## Main flow

| Step | Actor | System |
| --- | --- | --- |
| 1 | Reads `/health/live` and `/health/ready`. | Answers whether the process lives and whether the database answers. |
| 2 | Reads `/v1/operations/queue` and `/v1/operations/metrics`. | Counts the jobs that wait, run, are retried or failed, by type, reusing the counts for five seconds, and the durations of the last hour, as JSON or Prometheus text. |
| 3 | Reads `/v1/operations/engine`. | Answers the slots, threads, batch size, models and languages of the engine. |
| 4 |  | Every `RETENTION_INTERVAL_MS` deletes what passed its retention, target by target, in batches; a finished request leaves a tombstone for `RETENTION_TOMBSTONE_DAYS`. |

## Alternative flows

| ID | Starts at step | Condition | Behaviour | Ends |
| --- | --- | --- | --- | --- |
| A1 | 1 | The database does not answer. | Answers `503`. | End |
| A2 | 4 | A job of a request ends in `FAILED`. | Fails the request and publishes `notification_generated`. | End |
| A3 | 4 | The engine refuses the token of the service, or a job finds it not answering for longer than `ENGINE_UNAVAILABLE_GRACE_MS`. | Publishes `notification_generated` (`engine_unauthorized` or `engine_unavailable`), at most once every ten minutes per process; the jobs keep waiting. | Step 4 |

## Business rules

| ID | Rule |
| --- | --- |
| RN-008 | A result exists from completion until `RESULT_RETENTION_HOURS` after it. |
| RN-012 | A job that runs out of attempts fails its request and raises `notification_generated`. |

## Specification

Behaviour source of truth: [specification.puml](./specification.puml)

![Specification](./specification.svg)
