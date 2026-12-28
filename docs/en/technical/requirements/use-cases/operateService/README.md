---
id: UC-008
name: operateService
title: Operate the service
actor: Operator
package: Operations
status: draft
origin: code
sourceOfTruth: code
entryPoints: main.api, RETENTION_CLEANUP, GET /v1/operations/queue, GET /v1/operations/metrics, GET /v1/operations/engine, GET /health/live, GET /health/ready
requirement: RF-010, RF-011, RF-013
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
| Secondary actors | The orchestrator that probes the health routes; whoever listens to `notification_generated`. |
| Package | Operations |
| Goal | Watch the queue, the engine and the health, answer the alerts, and keep data within its retention. |
| Type | Primary, supporting |
| Level | User goal |
| Trigger | The operator reads a route of operations; the `worker` finds itself idle (retention every `RETENTION_INTERVAL_MS`, media sweep every minute); a job ends in `FAILED`. |
| Requirement | RF-010, RF-011, RF-013 |
| Domain entities | Job, Request, Transcript, Message |

## Context

Whoever runs the service checks that it is alive and ready, how much work is waiting and how long it takes, how full the engine is, how its slots are shared, and how often the speech model loops. The service deletes old data by itself and raises an alert when work fails for good or the engine needs a hand.

## Stakeholders and interests

| Stakeholder | Interest |
| --- | --- |
| Operator | Figures that are cheap to read at any volume; one alert per problem, not one per job; data deleted on time without manual work. |
| Requesters | Their results and addresses are not kept longer than promised; a `request.uuid` past its retention is never reused by mistake. |
| Orchestrator | Health answers that never wait on the rate limit. |

## Preconditions

- For the operations routes, a credential with `operations:read`. The health routes are open.
- For the counters of the engine, access to its internal network and its token.

## Postconditions

- Success: The operator has the figures; old data is deleted, a deleted request leaving a tombstone; failed work is reported.
- Failure: A database that does not answer makes `/health/ready` answer `503`; an engine that does not answer makes `/v1/operations/engine` answer `503`.

## Main flow

| Step | Actor | System |
| --- | --- | --- |
| 1 | Reads `/health/live` and `/health/ready`. | Answers that the process lives, and whether the database answers. |
| 2 | Reads `/v1/operations/queue`. | Counts the jobs pending, processing, retrying and failed, by type, with the age of the oldest pending, reusing the count for five seconds. |
| 3 | Reads `/v1/operations/metrics`, as JSON or, with `Accept: text/plain`, as Prometheus text. | Answers the messages of the last hour, the queue, and the calls to the engine of the last hour by operation, with retries, failures and average time. |
| 4 | Reads `/v1/operations/engine`. | Answers the slots, lanes, threads, batch size, memory budget, models and languages of the engine, and how its work is shared: windows per request, prepared reserve, pipeline and the requests at each step. |
| 5 | Reads `/metrics` of the engine, with its token. | The engine answers its counters: media prepared, windows, refusals, failures, work abandoned, audio, speech and compute seconds, and the repetition loops found, recovered and cut. |
| 6 |  | Every `RETENTION_INTERVAL_MS` the idle worker queues one `RETENTION_CLEANUP` per target, which deletes what passed its retention in batches; a deleted request leaves a tombstone for `RETENTION_TOMBSTONE_DAYS`. |
| 7 |  | Every minute the idle worker asks again for media not given in time, fails the requests out of questions and queues the plans that went missing. |

## Alternative flows

| ID | Starts at step | Condition | Behaviour | Ends |
| --- | --- | --- | --- | --- |
| A1 | 6 | A job of a request ends in `FAILED`. | Fails the request with the code the job kept, or `retries_exhausted`, and publishes `notification_generated` (`transcription_job_failed`) in the same transaction. | End |
| A2 | 6 | A job that belongs to no request ends in `FAILED`. | Raises the alert only. | End |
| A3 | 6 | The engine refuses the token of the service, or a job finds it not answering for longer than `ENGINE_UNAVAILABLE_GRACE_MS`. | Publishes `notification_generated` (`engine_unauthorized` or `engine_unavailable`), at most once every ten minutes per kind and process; the jobs keep waiting. | Step 6 |
| A4 | 5 | `speech_engine_loops_cut_total` grows. | The stretches left out are listed in the `review` of each result (see UC-005). | End |

## Exception flows

| ID | Starts at step | Condition | Behaviour | Ends |
| --- | --- | --- | --- | --- |
| E1 | 1 | The database does not answer. | `/health/ready` answers `503`. | End |
| E2 | 2, 3, 4 | No valid credential, no `operations:read`, or past the rate limit. | Answers `401`, `403` or `429`. | End |
| E3 | 4 | The engine does not answer. | Answers `503 engine_unavailable`. | End |
| E4 | 5 | No engine token. | The engine answers `401`. | End |

## Business rules

| ID | Rule |
| --- | --- |
| RN-008 | A result exists from completion until `RESULT_RETENTION_HOURS` after it. |
| RN-012 | A job that runs out of attempts fails its request and raises `notification_generated`. |
| RN-019 | The scheduling shown in step 4 follows the pipeline and the reserve. |
| RN-020 | The counters of loops follow the threshold `ENGINE_LOOP_REPEATS`. |
| RN-023 | The media sweep asks again and fails the requests out of questions. |

## Special requirements

| ID | How it constrains this use case |
| --- | --- |
| RNF-005 | The operations routes need `operations:read`; the health routes are open and never rate limited. |
| RNF-007 | The retention deletes results, requests and logs on time; the audit log never holds content. |
| RNF-008 | Each process validates its variables at start and lists every problem. |

## Extension points

None.

## Scenarios

| ID | Path | Expected outcome | Covered by |
| --- | --- | --- | --- |
| S1 | Step 2 | The queue counted without finished jobs, read once every few seconds | `tests/integration/request-lifecycle.spec.ts:286` |
| S2 | Step 3 | Every call to the engine written with its duration | `tests/integration/transcriptions.spec.ts:685` |
| S3 | Step 4 | Limits and requests at each step shown with the capacity | `tests/integration/window-scheduling.spec.ts:134`, `tests/integration/transcriptions.spec.ts:675` |
| S4 | Step 5 | The loop counters at `/metrics` | `engine/tests/test_server.py:266` |
| S5 | Step 6 | Every target swept past its retention | `tests/integration/worker.spec.ts:27` |
| S6 | Step 6, tombstone | A `request.uuid` past its retention transcribes nothing again | `tests/integration/request-lifecycle.spec.ts:154` |
| S7 | Step 7 | Media asked again and requests failed after the last question | `tests/integration/transcriptions.spec.ts:357` |
| S8 | Step 7 | A plan missing for a queued request queued again | `tests/integration/transcriptions.spec.ts:405` |
| S9 | A1 | Request failed and `notification_generated` when one of its jobs ends in `FAILED` | `tests/integration/worker.spec.ts:61` |
| S10 | A1 | A job that keeps asking to be tried again gives up at the attempt ceiling | `tests/integration/worker.spec.ts:94` |
| S11 | A2 | Only the alert when a job of no request fails | `tests/integration/worker.spec.ts:85` |
| S12 | A3 | Waits for an operator and alerts when the engine refuses the token; alerts past the grace | `tests/unit/requests.spec.ts:129`, `tests/unit/requests.spec.ts:136` |
| S13 | E2, health | `429` as the contract lists it; the health checks never limited | `tests/integration/rate-limits.spec.ts:51` |
| S14 | All | Every route of the service is in the contract, and no other | `tests/contract/openapi.spec.ts:110` |

## Specification

Behaviour source of truth: [specification.puml](./specification.puml)

### What the operator reads

![What the operator reads](./specification-watch.svg)

### What the service does on its own

![What the service does on its own](./specification.svg)
