---
id: UC-008
name: operateService
title: Operate the service
status: draft
origin: code
sourceOfTruth: code
---

# UC-008 Operate the service — analysis realization

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | [Requirements](../../../requirements/use-cases/operateService/README.md) | **Analysis** | [Design](../../../design/use-cases/operateService/README.md) | [Implementation](../../../implementation/use-cases/operateService/README.md) | [Tests](../../../implementation/use-cases/operateService/README.md#tests) |

Requirements: [README](../../../requirements/use-cases/operateService/README.md)

## Participating classes

| Class | Stereotype | Responsibility |
| --- | --- | --- |
| Operator | actor | Reads health, figures and counters; answers the alerts. |
| Operations API, Languages API | boundary | Health, queue, metrics and engine capacity with its scheduling. |
| Engine metrics API | boundary | Its own counters at `/metrics`, the loops among them. |
| JobController | control | Computes the figures from the queue, the calls to the engine and the metrics of the bus. |
| Worker, Retention runner, Media requests | control | Run the retention and the media sweep when idle, and report failed jobs. |
| Request ledger, Event outbox | control | Fail the request of a failed job and save `notification_generated`. |
| Job, Request, Transcript, Message | entity | What is counted, deleted or told. |

## Collaboration

### What the operator reads

![What the operator reads](./collaboration.svg)

### What the worker does on its own

![What the worker does on its own](./collaboration-background.svg)

## Paths

| Path of the specification | Messages |
| --- | --- |
| Main flow | 1 to 9 |
| A1: a job of a request FAILED | 10, 11, 12 |
| A2: a job without request FAILED; A3: engine alerts | 11, 12 |
| A4: loops cut | 4 |
| E1, E2, E3, E4 | 1, 2 or 4 refused |

## Notes

The retention runs as ordinary jobs of the queue, so it shares workers, leases and attempts with the rest of the work. The counters of the engine, the repetition loops among them, are read from the engine itself, on its internal network.
