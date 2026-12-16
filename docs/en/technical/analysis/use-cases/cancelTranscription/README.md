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
| Transcriptions API, Order consumer | boundary | Receive the cancellation. |
| Request ledger | control | The only place that changes the status of a request. |
| Request, Window, Job | entity | What the cancellation changes or forgets. A transcript is never erased by it. |

## Collaboration

![Collaboration](./collaboration.svg)

## Notes

The status changes only if the status read is still the current one, in one statement, so a cancellation and the end of a window never both win. Only a request still being worked on is canceled; one that already ended (completed, rejected, failed, canceled) is left as it is, with its result, and nothing is published.
