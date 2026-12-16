---
id: UC-004
name: followTranscription
title: Follow transcriptions
status: draft
origin: code
sourceOfTruth: code
---

# UC-004 Follow transcriptions — analysis realization

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | [Requirements](../../../requirements/use-cases/followTranscription/README.md) | **Analysis** | [Design](../../../design/use-cases/followTranscription/README.md) | [Implementation](../../../implementation/use-cases/followTranscription/README.md) | [Tests](../../../implementation/use-cases/followTranscription/README.md#tests) |

Requirements: [README](../../../requirements/use-cases/followTranscription/README.md)

## Participating classes

| Class | Stereotype | Responsibility |
| --- | --- | --- |
| Transcriptions API | boundary | Reads one request or a page. |
| Request reader | control | Applies visibility and pagination. |
| Request views | control | Turns a stored request into what the API shows. |
| Request | entity | The stored request. |

## Collaboration

![Collaboration](./collaboration.svg)

## Notes

The status in the API is lower case; in the database it is the enum `RequestStatus`, and each value means one thing. `stage` and `waiting_for` say more within a status, and `failure.side` tells a rejected request from a failed one. The history is written in the same statement as each change of status, with its reason from a closed set.
