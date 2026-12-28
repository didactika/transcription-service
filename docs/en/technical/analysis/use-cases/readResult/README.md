---
id: UC-005
name: readResult
title: Read a result
status: draft
origin: code
sourceOfTruth: code
---

# UC-005 Read a result — analysis realization

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | [Requirements](../../../requirements/use-cases/readResult/README.md) | **Analysis** | [Design](../../../design/use-cases/readResult/README.md) | [Implementation](../../../implementation/use-cases/readResult/README.md) | [Tests](../../../implementation/use-cases/readResult/README.md#tests) |

Requirements: [README](../../../requirements/use-cases/readResult/README.md)

## Participating classes

| Class | Stereotype | Responsibility |
| --- | --- | --- |
| Requester | actor | Asks for the result in a format. |
| Transcriptions API | boundary | Checks the credential, the scope and the query; returns the result with its content type. |
| RequestController | control | Checks visibility, status and expiry. |
| Request views | control | Writes the JSON result, with `review` and the words when asked for. |
| Subtitle formats | control | Writes WebVTT, SubRip and text. |
| Request, Transcript, ReviewStretch | entity | The request, its stored segments and words, and the stretches left out. |

## Collaboration

![Collaboration](./collaboration.svg)

## Paths

| Path of the specification | Messages |
| --- | --- |
| Main flow | 1, 2, 3, 4, 5 |
| A1, A2: subtitles or text | 1, 2, 3, 4, 6 |
| A3, A4: review, words | 5, 5a |
| A5: `transcriptions:read_all` | 3 finds any request |
| E1, E2: credential, query | 2 refused |
| E3, E4: not visible or not completed | 3 answers `404` or `409` |
| E5: past its retention | 4 finds no transcript; `410` |

## Notes

The fingerprint (`sha256`) and the size are computed on the canonical JSON of the segments, so every reader gets the same fingerprint whatever the order of the keys. `review` travels only in the JSON: the subtitles and the text carry the segments alone.
