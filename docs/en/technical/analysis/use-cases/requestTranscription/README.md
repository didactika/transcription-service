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
| Requester | actor | Asks with an address and options. |
| Transcriptions API | boundary | Checks the credential and the scope, receives the request and answers with its view. |
| RequestController | control | Validates the body, applies idempotence and has the request stored with its plan job. |
| Address check | control | Decides whether an address may be read. |
| Request ledger | control | Creates the request `queued` with its history and queues its plan, in one transaction. |
| Request, Job | entity | The stored request and the job that plans it. |

## Collaboration

![Collaboration](./collaboration.svg)

## Paths

| Path of the specification | Messages |
| --- | --- |
| Main flow | 1 to 8 |
| A1, A2: repeated `request.uuid` | 4 or 5 finds it; 8 answers `200` |
| A3: engine away for the options | 2 goes on |
| E1, E2, E3: credential, scope, rate | 1 is refused by the API |
| E4, E5, E9: body and options | 2 is refused (`400`, `413`, `415`, `422`) |
| E6: address | 3 answers no; `422` |
| E7, E8: `request.uuid` of another requester or past its retention | 4 finds it; `409` |

## Notes

The address is checked twice: here, before anything is stored, and again in the engine, which also checks every address the name resolves to and that every redirection stays on HTTPS and public addresses. The check here keeps a bad address from costing a job.
