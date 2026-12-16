---
id: ANA
status: draft
origin: code
sourceOfTruth: code
---

# Analysis

## Analysis classes

![Analysis classes](./class-diagram.svg)

Stereotypes: `<<boundary>>` interface, `<<control>>` coordination, `<<entity>>` domain information.

| Class | Stereotype | Responsibility |
| --- | --- | --- |
| Transcriptions API, Languages API, Operations API, Contracts API | boundary | The HTTP routes through which requesters and operators work. |
| Order consumer, Event relay | boundary | Take the orders from the bus and send the events to it. |
| Worker | boundary | Takes the jobs of the queue and hands each to its runner. |
| Speech engine | boundary | The separate process that reads audio and runs the models. |
| keys command | boundary | Creates keys and prints them. |
| Request intake | control | Validates a request, applies idempotence and stores it with its plan. |
| Request reader | control | Shows a request, a page of requests or a result, to whoever may see it. |
| Request ledger | control | The only place that changes the status of a request, with its history and its event. |
| Address check | control | Decides whether an address may be read. |
| Message guard | control | Checks signatures and opens sealed fields of the orders. |
| Media requests | control | Asks the ordering service for the address of a medium when its turn comes, asks again, and fails the request when the questions run out. |
| Plan runner, Window runner, Assembly runner | control | Carry a request from its plan to its result. |
| Engine outcomes | control | Decide whether a failed call to the engine means wait, retry or fail. |
| Loop finder | control | Inside the engine, finds repetition loops in the words of a piece, has the piece decoded again, and leaves out what loops again. |
| Event outbox | control | Saves each event in the transaction of its change. |
| Operations reader, Retention runner | control | Compute the figures of the service and delete what passed its retention. |
| Request, Window, Transcript, Review stretch, Job, Message | entity | The stored information. |

## Use-case realizations

| ID | Use case | Collaboration |
| --- | --- | --- |
| UC-001 | [Ask for a transcription](./use-cases/requestTranscription/README.md) | [collaboration](./use-cases/requestTranscription/collaboration.svg) |
| UC-002 | [Order a transcription on the bus](./use-cases/orderTranscription/README.md) | [collaboration](./use-cases/orderTranscription/collaboration.svg) |
| UC-003 | [Transcribe a medium](./use-cases/transcribeMedium/README.md) | [collaboration](./use-cases/transcribeMedium/collaboration.svg) |
| UC-004 | [Follow transcriptions](./use-cases/followTranscription/README.md) | [collaboration](./use-cases/followTranscription/collaboration.svg) |
| UC-005 | [Read a result](./use-cases/readResult/README.md) | [collaboration](./use-cases/readResult/collaboration.svg) |
| UC-006 | [Cancel a transcription](./use-cases/cancelTranscription/README.md) | [collaboration](./use-cases/cancelTranscription/collaboration.svg) |
| UC-007 | [List the languages](./use-cases/listLanguages/README.md) | [collaboration](./use-cases/listLanguages/collaboration.svg) |
| UC-008 | [Operate the service](./use-cases/operateService/README.md) | [collaboration](./use-cases/operateService/collaboration.svg) |
| UC-009 | [Create keys](./use-cases/createKeys/README.md) | [collaboration](./use-cases/createKeys/collaboration.svg) |
| UC-010 | [Read the contracts](./use-cases/readContracts/README.md) | [collaboration](./use-cases/readContracts/collaboration.svg) |
