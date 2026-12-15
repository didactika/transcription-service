---
id: UC-001
name: requestTranscription
title: Ask for a transcription
status: draft
origin: code
sourceOfTruth: code
---

# UC-001 Ask for a transcription — analysis realization

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | [Requirements](../../../requirements/use-cases/requestTranscription/README.md) | **Analysis** | [Design](../../../design/use-cases/requestTranscription/README.md) | [Implementation](../../../implementation/use-cases/requestTranscription/README.md) | [Tests](../../../implementation/use-cases/requestTranscription/README.md#tests) |

Requirements: [README](../../../requirements/use-cases/requestTranscription/README.md)

## Participating classes

| Class | Stereotype | Responsibility |
| --- | --- | --- |
| Transcriptions API | boundary | Receives the request and answers with its view. |
| Request intake | control | Validates, applies idempotence and stores the request with its plan job. |
| Address check | control | Decides whether an address may be read. |
| Request ledger | control | Fails an order whose address may not be read, with its event. |
| Request, Job | entity | The stored request and the job that plans it. |

## Collaboration

![Collaboration](./collaboration.svg)

## Notes

The address is checked twice: here, before anything is stored, and again in the engine, which also checks every address the name resolves to and that every redirection stays on HTTPS and public addresses. The check here keeps a bad address from costing a job.
