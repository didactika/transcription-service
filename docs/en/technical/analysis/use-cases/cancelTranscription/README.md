---
id: UC-006
name: cancelTranscription
title: Cancel a transcription
status: draft
origin: code
sourceOfTruth: code
---

# UC-006 Cancel a transcription — analysis realization

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | [Requirements](../../../requirements/use-cases/cancelTranscription/README.md) | **Analysis** | [Design](../../../design/use-cases/cancelTranscription/README.md) | [Implementation](../../../implementation/use-cases/cancelTranscription/README.md) | [Tests](../../../implementation/use-cases/cancelTranscription/README.md#tests) |

Requirements: [README](../../../requirements/use-cases/cancelTranscription/README.md)

## Participating classes

| Class | Stereotype | Responsibility |
| --- | --- | --- |
| Requester, Ordering service | actor | Cancel over HTTP or by order. |
| Transcriptions API, Order consumer | boundary | Receive the cancellation. |
| Request intake | control | Checks that the caller asked for the request, or applies the cancellations of a batch first. |
| Request ledger | control | The only place that changes the status of a request; closes its work. |
| Request, Window, Job, Message | entity | What the cancellation changes or forgets, and its event. A transcript is never erased by it. |

## Collaboration

![Collaboration](./collaboration.svg)

## Paths

| Path of the specification | Messages |
| --- | --- |
| Main flow | 1, 2, 3, 4, 5, 6, 7 |
| A1: by order | 1b, 2b, 3, 4, 5, 6, 7 |
| A2, A5: already ended | 4 changes nothing; nothing published |
| A3: before its order | 4b creates the request canceled; 7 |
| A4: past its retention | 4 finds the tombstone; nothing |
| E3: another requester | 3 finds it not owned; `404` |

## Notes

The status changes only if the status read is still the current one, in one statement, so a cancellation and the end of a window never both win. Only a request still being worked on is canceled; one that already ended (completed, rejected, failed, canceled) is left as it is, with its result, and nothing is published.
