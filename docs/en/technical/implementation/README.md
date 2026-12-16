---
id: IMP
status: draft
origin: code
sourceOfTruth: code
---

# Implementation

This folder links the model to the code. The [code map](./code-map.md) lists each model element and where it lives; each use case has a card with its code and its tests. Paths start at the root of the repository: `src/` for the control plane, `engine/` for the speech engine, `tests/` and `engine/tests/` for the tests.

| ID | Use case | Card |
| --- | --- | --- |
| UC-001 | Ask for a transcription | [implementation](./use-cases/requestTranscription/README.md) |
| UC-002 | Order a transcription on the bus | [implementation](./use-cases/orderTranscription/README.md) |
| UC-003 | Transcribe a medium | [implementation](./use-cases/transcribeMedium/README.md) |
| UC-004 | Follow transcriptions | [implementation](./use-cases/followTranscription/README.md) |
| UC-005 | Read a result | [implementation](./use-cases/readResult/README.md) |
| UC-006 | Cancel a transcription | [implementation](./use-cases/cancelTranscription/README.md) |
| UC-007 | List the languages | [implementation](./use-cases/listLanguages/README.md) |
| UC-008 | Operate the service | [implementation](./use-cases/operateService/README.md) |
| UC-009 | Create keys | [implementation](./use-cases/createKeys/README.md) |
| UC-010 | Read the contracts | [implementation](./use-cases/readContracts/README.md) |
