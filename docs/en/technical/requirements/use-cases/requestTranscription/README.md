---
id: UC-001
name: requestTranscription
title: Ask for a transcription
actor: Requester
package: Requests
status: draft
origin: code
sourceOfTruth: code
requirement: RF-001
includes: transcribeMedium
extends: 
---

# UC-001 Ask for a transcription

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | **Requirements** | [Analysis](../../../analysis/use-cases/requestTranscription/README.md) | [Design](../../../design/use-cases/requestTranscription/README.md) | [Implementation](../../../implementation/use-cases/requestTranscription/README.md) | [Tests](../../../implementation/use-cases/requestTranscription/README.md#tests) |

## Use-case information

| Field | Value |
| --- | --- |
| Actor | Requester |
| Package | Requests |
| Goal | Have the speech of a medium at an HTTPS address turned into text. |
| Type | Primary, essential |
| Level | User goal |
| Requirement | RF-001 |
| Domain entities | Request, Medium, Job |

## Context

An application has an audio or video file at an address and needs its text, with times. It asks once and comes back for the result, or follows the events. It never sends the file itself: the service reads only the audio, from the address.

## Preconditions

- The requester holds a service key or a token with the scope `transcriptions:write`.
- The medium is reachable at an HTTPS address of an allowed host.

## Postconditions

- Success: One request exists in status `queued` with its plan job queued, or the request already stored under the same `request.uuid` is returned unchanged.
- Failure: Nothing is stored; the answer says why, as a problem document.

## Main flow

| Step | Actor | System |
| --- | --- | --- |
| 1 | Sends `POST /v1/transcriptions` with `media.url` and, optionally, `request.uuid`, `reference`, `priority`, the expected languages and the shape of the segments. | Checks the body against its schema and fills the defaults. |
| 2 |  | Checks the address: HTTPS, no credentials, an allowed host, not a private network. |
| 3 |  | Stores the request in `queued` and queues `TRANSCRIPTION_PLAN` with the priority asked for, in one transaction. |
| 4 | Receives `201` with the request. | Continues with [Transcribe a medium](../transcribeMedium/README.md). |

## Alternative flows

| ID | Starts at step | Condition | Behaviour | Ends |
| --- | --- | --- | --- | --- |
| A1 | 1 | The body does not follow the schema, or the address may not be read. | Answers `400` or `422 media_host_not_allowed`; nothing is stored. | End |
| A2 | 3 | The same requester already sent this `request.uuid`. | Answers `200` with the stored request and creates no new work. | End |
| A3 | 3 | Another requester used this `request.uuid`. | Answers `409 request_uuid_taken`. | End |
| A4 | 3 | This `request.uuid` belonged to a request past its retention. | Answers `409 request_uuid_expired`; nothing is stored. | End |

## Business rules

| ID | Rule |
| --- | --- |
| RN-001 | A repeated `request.uuid` creates no new work, also while the tombstone of its request is kept. |
| RN-002 | Only HTTPS addresses without credentials, of an allowed host and outside private networks are read. |

## Specification

Behaviour source of truth: [specification.puml](./specification.puml)

![Specification](./specification.svg)
