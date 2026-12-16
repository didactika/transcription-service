---
id: UC-003
name: transcribeMedium
title: Transcribe a medium
status: draft
origin: code
sourceOfTruth: code
---

# UC-003 Transcribe a medium — analysis realization

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | [Requirements](../../../requirements/use-cases/transcribeMedium/README.md) | **Analysis** | [Design](../../../design/use-cases/transcribeMedium/README.md) | [Implementation](../../../implementation/use-cases/transcribeMedium/README.md) | [Tests](../../../implementation/use-cases/transcribeMedium/README.md#tests) |

Requirements: [README](../../../requirements/use-cases/transcribeMedium/README.md)

## Participating classes

| Class | Stereotype | Responsibility |
| --- | --- | --- |
| Worker | boundary | Takes the jobs of the queue and routes each type to its runner. |
| Plan runner | control | Has the medium prepared and plans the windows. |
| Window planner | control | Cuts regions into windows between pauses. |
| Window runner | control | Has one window transcribed and saves its words. |
| Assembly runner, Segment builder | control | Join the words into segments and store the result. |
| Speech engine | boundary | Reads the audio, finds regions and languages, runs the models. |
| Request, Window, Transcript | entity | What is stored at each step. |

## Collaboration

![Collaboration](./collaboration.svg)

## Notes

Every runner changes the status of the request in the same statement that checks it, so a job that arrives after its request ended does nothing and is skipped with its reason (`details.skippedReason`). The engine admits work by slots and by a memory budget and answers `429` instead of running out of memory.
