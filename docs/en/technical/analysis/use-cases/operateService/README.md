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
| Operations API | boundary | Health, queue, metrics and engine. |
| Operations reader | control | Computes the figures from the queue and the call log. |
| Service worker, Retention runner | control | Run the retention and report failed jobs. |
| Job, Call log, Request | entity | What is counted and deleted. |

## Collaboration

![Collaboration](./collaboration.svg)

## Notes

The retention runs as ordinary jobs of the queue, so it shares workers, leases and attempts with the rest of the work.
