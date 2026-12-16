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
| Assembly runner, Segment builder | control | Join the words into segments, gather the review of every window and store the result. |
| Request ledger | control | Changes the status of the request and keeps windows, words and review, with their events. |
| Request, Window, Transcript, Review stretch | entity | What is stored at each step. |

## Collaboration

![Collaboration](./collaboration.svg)

## Paths

| Path of the specification | Messages |
| --- | --- |
| Main flow | 1 to 17 |
| A1, A9: medium asked for | 2 asks the media requests; the plan waits |
| A3: no speech | 6 goes straight to the assembly (14) |
| A5-A7, A14, E3-E5: engine full, away, refusing the token, failing | 4 or 9 answer an error; the engine outcomes decide |
| A8: medium lost | 9 answers `404`; the window runner repeats 3 and then 9 |
| A10: loop recovered | 10 finds a loop; 11 decodes the piece again; the new words replace it |
| A11: loop cut | 11 loops again; 12 reports the stretch; 13 keeps it in the window |
| E1, E2, E6: rejected or failed | the ledger ends the request with its code |

## Notes

Every runner changes the status of the request in the same statement that checks it, so a job that arrives after its request ended does nothing and is skipped with its reason (`details.skippedReason`). The engine admits work by slots and by a memory budget and answers `429` instead of running out of memory. The loop finder works inside the engine, on each piece the model decoded: it never fails the request, it only drops words and reports where.
