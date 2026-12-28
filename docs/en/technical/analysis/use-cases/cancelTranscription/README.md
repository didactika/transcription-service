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
| RequestController | control | Checks that the caller asked for the request, or applies the cancellations of a batch first. |
| Request ledger | control | The only place that changes the status of a request; closes its work. |
| Request, Window, Job, Message | entity | What the cancellation changes or forgets, and its event. A transcript is never erased by it. |

## Collaboration

![Collaboration](./collaboration.svg)

## Paths

| Path of the specification | Messages |
| --- | --- |
| Main flow | 1 to 7 |
| A1: by order | 1b, 2b |
| A2: already ended; A5: canceled at once | 4a finds nothing to change |
| A3: cancellation first | 4b |
| A4: past its retention | 4 does nothing |
| E1, E2: credential, uuid | 1 refused |
| E3: not the caller’s | 3 answers `404` |
| E4: order not readable | 1b is acknowledged |

## Notes

The status changes only if the status read is still the current one, in one statement, so a cancellation and the end of a window never both win. Only a request still being worked on is canceled; one that already ended (completed, rejected, failed, canceled) is left as it is, with its result, and nothing is published.
