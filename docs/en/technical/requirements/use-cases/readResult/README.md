---
id: UC-005
name: readResult
title: Read a result
actor: Requester
package: Requests
status: draft
origin: code
sourceOfTruth: code
entryPoints: GET /v1/transcriptions/:uuid/result
requirement: RF-005, RF-013
includes: 
extends: 
---

# UC-005 Read a result

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | **Requirements** | [Analysis](../../../analysis/use-cases/readResult/README.md) | [Design](../../../design/use-cases/readResult/README.md) | [Implementation](../../../implementation/use-cases/readResult/README.md) | [Tests](../../../implementation/use-cases/readResult/README.md#tests) |

## Use-case information

| Field | Value |
| --- | --- |
| Actor | Requester |
| Secondary actors | None. |
| Package | Requests |
| Goal | Get the text of a completed request in the format needed, and know which stretches were left out for review. |
| Type | Primary, essential |
| Level | User goal |
| Trigger | `GET /v1/transcriptions/{uuid}/result` |
| Requirement | RF-005, RF-013 |
| Domain entities | Transcript, Segment, Review stretch |

## Context

Once a request is completed, its result can be read as JSON with segments, the stretches left out for review and, when asked for, words; as WebVTT or SubRip subtitles; or as plain text. The JSON says in `transcript.review` where the speech model looped and its words were left out, so that someone can check those stretches; the subtitles and the text carry only the segments.

## Stakeholders and interests

| Stakeholder | Interest |
| --- | --- |
| Requester | The result in the format it needs, the same fingerprint whoever reads it, and the stretches to check before publishing subtitles. |
| Person reading the subtitles | Subtitles that mark the lines in another language. |
| Other requesters | Their results stay invisible. |

## Preconditions

- The requester holds the scope `transcriptions:read` and may see the request.
- The request is `completed`, and its result is within `RESULT_RETENTION_HOURS`.

## Postconditions

- Success: The requester has the result in the format asked for. Nothing changes.
- Failure: The answer says that the result is not ready, no longer kept, or not visible.

## Main flow

| Step | Actor | System |
| --- | --- | --- |
| 1 | Sends `GET /v1/transcriptions/{uuid}/result` with `format` and `words`. | Identifies the credential, checks `transcriptions:read`, that `uuid` is a uuid and the query. |
| 2 |  | Finds the request among those the requester may see and checks that it is `completed`. |
| 3 |  | Reads its transcript. |
| 4 |  | For `format=json`, writes the request, the transcript (language, languages, length, number of segments, fingerprint and size, `review`, the segments and, with `words=true`, the words) and the metrics (compute time, model of each language) with `expires_at`. |
| 5 | Receives `200` with the result and its content type. |  |

## Alternative flows

| ID | Starts at step | Condition | Behaviour | Ends |
| --- | --- | --- | --- | --- |
| A1 | 4 | `format=vtt`. | Writes WebVTT with escaped text; a segment in another language than the main one gets a language span. `text/vtt`. | Step 5 |
| A2 | 4 | `format=srt` or `format=text`. | Writes SubRip (`application/x-subrip`) or plain text (`text/plain`). | Step 5 |
| A3 | 4 | The engine left stretches out. | `transcript.review` lists each one with `start_ms`, `end_ms` and `reason: repetition`, in time order; empty when none was. The subtitles and the text do not carry it. | Step 5 |
| A4 | 4 | `words=true` and the request did not ask for word timestamps. | Answers `words` as an empty list. | Step 5 |
| A5 | 2 | The requester holds `transcriptions:read_all`. | Reads the result of any request. | Step 3 |

## Exception flows

| ID | Starts at step | Condition | Behaviour | Ends |
| --- | --- | --- | --- | --- |
| E1 | 1 | No valid credential, no `transcriptions:read`, or past the rate limit. | Answers `401`, `403` or `429`. | End |
| E2 | 1 | `uuid` is not a uuid, or the query has an unknown parameter or value. | Answers `400`. | End |
| E3 | 2 | The request does not exist or belongs to another requester. | Answers `404 not_found`. | End |
| E4 | 2 | The request is not `completed`: still being worked on, rejected, failed or canceled. | Answers `409 result_not_ready`, with its status. | End |
| E5 | 3 | The result passed `RESULT_RETENTION_HOURS` and was deleted. | Answers `410 result_expired`. | End |

## Business rules

| ID | Rule |
| --- | --- |
| RN-007 | A requester sees only its own requests, unless it holds `transcriptions:read_all`. |
| RN-008 | A result exists from completion until `RESULT_RETENTION_HOURS` after it. |
| RN-022 | `review` lists every stretch left out, in time order; it is empty when nothing was left out. |

## Special requirements

| ID | How it constrains this use case |
| --- | --- |
| RNF-005 | The route needs `transcriptions:read`. |
| RNF-007 | Results are deleted after `RESULT_RETENTION_HOURS`. |
| RNF-009 | The JSON follows `docs/api/openapi.yaml`; the fingerprint is that of the canonical JSON of the segments, the same as in the events. |

## Extension points

None.

## Scenarios

| ID | Path | Expected outcome | Covered by |
| --- | --- | --- | --- |
| S1 | Main flow, A1, A2 | WebVTT, SubRip, text and JSON with the words when they were asked for | `tests/integration/transcriptions.spec.ts:99` |
| S2 | A3 | `review` in the JSON result, as stored and as in the event | `tests/integration/transcriptions.spec.ts:159` |
| S3 | A3, nothing left out | Empty `review`, also from an engine that does not report it | `tests/integration/transcriptions.spec.ts:185` |
| S4 | E4 and E5 | `409` before completion, `410` past the retention | `tests/integration/transcriptions.spec.ts:637` |
| S5 | E4, canceled | No result for a canceled transcription | `tests/integration/api-edges.spec.ts:132` |
| S6 | A1 | WebVTT with escaped text and language spans | `tests/unit/domain.spec.ts:64` |
| S7 | A2 | SubRip and plain text | `tests/unit/domain.spec.ts:68` |
| S8 | Step 4 | The same fingerprint as the parts of the event | `tests/integration/transcriptions.spec.ts:650` |

## Specification

Behaviour source of truth: [specification.puml](./specification.puml)

![Specification](./specification.svg)
