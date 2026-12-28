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
| Worker | boundary | Takes the jobs of the queue and routes each type to its runner; shares the slots between requests. |
| Plan runner | control | Has the medium prepared and plans the windows; asks for the medium of an order without address. |
| Media requests | control | Asks for the address of a medium, or for a new one when it stopped opening the medium. |
| Window planner | control | Cuts regions into windows between pauses. |
| Window runner | control | Has one window transcribed and saves its words and its review; reads a lost medium again. |
| Engine outcomes | control | Decides whether a failed call waits, retries or fails the request, and raises the alerts of the engine. |
| Speech engine | boundary | Reads the audio, finds regions and languages, runs the models. |
| Loop finder | control | Finds repetition loops in the words of each piece, has the piece decoded again in two parts, leaves out what loops again and reports its stretch. |
| TranscriptController, Segment builder | control | Join the words into segments, gather the review of every window and store the result. |
| Request ledger | control | Changes the status of the request and keeps windows, words and review, with their events. |
| Request, Window, Transcript, ReviewStretch | entity | What is stored at each step. |

## Collaboration

### The plan

![The plan](./collaboration.svg)

### The windows

![The windows](./collaboration-windows.svg)

### The assembly

![The assembly](./collaboration-assembly.svg)

## Paths

| Path of the specification | Messages |
| --- | --- |
| Main flow | 1, 3 to 10, 13, 14, 16 to 20 |
| A1, A9: medium asked for | 2 asks; the plan waits |
| A2, A3, A4: one language, no speech, language without model | 5 plans; with no speech 6 goes to 16 |
| A5, A6, A7, A14: engine full, away, refusing, failing | 13, 15: the outcomes decide |
| A8: medium lost | 9 answers `404`; 4 and 9 again |
| A10, A11, A12: loops | 10, 11, 12 |
| A13: no `review`; A15: request ended | 14 stores an empty one; 1 skips |
| E1, E2, E3, E7: rejected or refused | 4 or 5 end the request |
| E4, E5: attempts or waits run out; E6: result too large | 15 fails it; 18 fails it |

## Notes

Every runner changes the status of the request in the same statement that checks it, so a job that arrives after its request ended does nothing and is skipped with its reason (`details.skippedReason`). The engine admits work by slots and by a memory budget and answers `429` instead of running out of memory. The loop finder works inside the engine, on each piece the model decoded: it never fails the request, it only drops words and reports where.
