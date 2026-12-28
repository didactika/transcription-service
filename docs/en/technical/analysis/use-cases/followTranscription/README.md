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
| Requester | actor | Reads one request or a page of them. |
| Transcriptions API | boundary | Checks the credential, the scope and the query; reads one request or a page. |
| RequestController | control | Applies visibility, filters and pagination by number or by cursor. |
| Request views | control | Turns a stored request into what the API shows. |
| Request | entity | The stored request. |

## Collaboration

![Collaboration](./collaboration.svg)

## Paths

| Path of the specification | Messages |
| --- | --- |
| Main flow | 1 to 4 |
| A1: `transcriptions:read_all`; A2: no page and no cursor | 3 without the filter of the owner; 2 gives the first page |
| E1, E2, E3, E5, E6: credential, rate, uuid, query, cursor | 1 or 2 refused with `400`, `401`, `403`, `429` |
| E4: request of another requester | 3 finds nothing; `404` |

## Notes

The status in the API is lower case; in the database it is the enum `RequestStatus`, and each value means one thing. `stage` and `waiting_for` say more within a status, and `failure.side` tells a rejected request from a failed one. The history is written in the same statement as each change of status, with its reason from a closed set.
