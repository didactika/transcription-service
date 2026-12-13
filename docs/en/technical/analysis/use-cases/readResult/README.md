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
| Transcriptions API | boundary | Returns the result. |
| Request reader | control | Checks visibility, status and expiry. |
| Subtitle formats | control | Writes WebVTT, SubRip and text. |
| Transcript | entity | The stored segments and words. |

## Collaboration

![Collaboration](./collaboration.svg)

## Notes

The fingerprint (`sha256`) and the size are computed on the canonical JSON of the segments, so every reader gets the same fingerprint whatever the order of the keys.
