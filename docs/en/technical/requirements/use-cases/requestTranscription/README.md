---
id: UC-001
name: requestTranscription
title: Ask for a transcription
actor: Requester
package: Requests
status: draft
origin: code
sourceOfTruth: code
entryPoints: POST /v1/transcriptions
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
| Secondary actors | The speech engine, only to check options other than the defaults; the medium is not opened here: the engine reads it later, in [Transcribe a medium](../transcribeMedium/README.md). |
| Package | Requests |
| Goal | Have the speech of a medium at an HTTPS address turned into text. |
| Type | Primary, essential |
| Level | User goal |
| Trigger | `POST /v1/transcriptions` |
| Requirement | RF-001 |
| Domain entities | Request, Medium, Job, Credential |

## Context

An application has an audio or video file at an address and needs its text, with times. It asks once and comes back for the result, or follows the events. It never sends the file itself: the service reads only the audio, from the address. Asking is idempotent, so a client that is not sure its request arrived can send it again with the same `request.uuid`.

## Stakeholders and interests

| Stakeholder | Interest |
| --- | --- |
| Requester | One request per `request.uuid`, however often it is sent; to be told at once, with nothing stored, when the address or the body is refused. |
| Other requesters | Their `request.uuid` can never be taken or read through this route. |
| Operator | A bad address costs no job and no call to the engine; every request created leaves an audit entry without content or credentials. |
| Media host | Is never asked for an address the service may not read. |

## Preconditions

- The requester holds a service key or a token with the scope `transcriptions:write`.
- The requester and its address are within the rate limits.

## Postconditions

- Success: One request exists in `queued`, waiting for `pipeline`, with the step `queued` in its history, and its `TRANSCRIPTION_PLAN` job is queued; the audit log has `request_transcription`. Or the request already stored under the same `request.uuid` by the same requester is returned unchanged.
- Failure: Nothing is stored; the answer is a problem document with its status and code.
- Minimal guarantee: there is never more than one request for one `request.uuid`, also when it is sent several times at once.

## Main flow

| Step | Actor | System |
| --- | --- | --- |
| 1 | Sends `POST /v1/transcriptions` with `media.url` and, optionally, `request.uuid`, `reference`, `priority`, `media.content_type`, `media.duration_seconds`, `options.languages`, `options.word_timestamps`, `options.segmentation`, `options.transcript_mode` and `options.region_max_seconds`. | Checks the rate limit of the address, identifies the credential, checks the scope `transcriptions:write` and the rate limit of the identity. |
| 2 |  | Validates the body against its schema, unknown fields refused, and fills the defaults: `priority` `normal`, no languages, no words, the segmentation of the service, a `verbatim` transcript; language codes are lower-cased. When `transcript_mode` is not `verbatim` or `region_max_seconds` is given, asks the engine whether the models of the languages can do them (RN-023). |
| 3 |  | Checks the address: HTTPS, no user or password, a host of `MEDIA_ALLOWED_HOSTS` when the list is set, not a private network. |
| 4 |  | Takes the `request.uuid` given, or a new one, and finds no request and no tombstone with it. |
| 5 |  | In one transaction stores the request in `queued`, waiting for `pipeline`, and queues `TRANSCRIPTION_PLAN` ahead of the orders of the bus, by its priority. |
| 6 |  | Records `request_transcription` in the audit log. |
| 7 | Receives `201` with the request. |  |
| 8 |  | The work goes on in [Transcribe a medium](../transcribeMedium/README.md). |

## Alternative flows

| ID | Starts at step | Condition | Behaviour | Ends |
| --- | --- | --- | --- | --- |
| A1 | 4 | The same requester already sent this `request.uuid`. | Answers `200` with the stored request as it is; creates no work and records nothing. | End |
| A2 | 5 | The same requester sends the same `request.uuid` several times at once. | Exactly one call stores it and answers `201`; the others find it and answer `200`. | End |
| A3 | 2 | The engine does not answer the check of the options. | Takes the request and logs it; the engine checks the options again before it reads the medium ([Transcribe a medium](../transcribeMedium/README.md), E7). | Step 3 |

## Exception flows

| ID | Starts at step | Condition | Behaviour | Ends |
| --- | --- | --- | --- | --- |
| E1 | 1 | No credential, or one that is not valid, expired or removed. | Answers `401 unauthorized` and counts a failed authentication of the address. | End |
| E2 | 1 | The credential lacks `transcriptions:write`. | Answers `403 insufficient_scope`. | End |
| E3 | 1 | The address went past its failed authentications, or the identity past its requests. | Answers `429 rate_limited`, before any credential is checked when it is the address. | End |
| E4 | 2 | The body is not JSON or is too large. | Answers `415 unsupported_media_type` or `413 payload_too_large`. | End |
| E5 | 2 | The body does not follow the schema: an unknown field, a code that is not a language, text with a NUL character or broken UTF-16, a value out of its limits. | Answers `400 invalid_request` with the first problem; nothing is stored. | End |
| E6 | 3 | The address may not be read. | Answers `422 media_host_not_allowed`; nothing is stored. | End |
| E7 | 4 | Another requester used this `request.uuid`, also when the caller holds `transcriptions:read_all`. | Answers `409 request_uuid_taken`. | End |
| E8 | 4 | This `request.uuid` belonged to a request past its retention. | Answers `409 request_uuid_expired`; nothing is stored. | End |
| E9 | 2 | The model of the engine cannot do the options: `clean` for a model that writes `verbatim` only, or a `region_max_seconds` outside its clip. | Answers `422 option_unsupported` with `allowed`, what may be sent instead; nothing is stored. | End |

## Business rules

| ID | Rule |
| --- | --- |
| RN-001 | A repeated `request.uuid` creates no new work, also while the tombstone of its request is kept; one used by another requester is refused. |
| RN-002 | Only HTTPS addresses without credentials, of an allowed host and outside private networks are read. |
| RN-023 | An option is never ignored: what a model of the request cannot do is refused with `option_unsupported`; only the `422` of the API says what may be sent instead (`allowed`). |
| RN-019 | The request waits for its turn in the pipeline; requests of the API go ahead of the orders of the bus. |

## Special requirements

| ID | How it constrains this use case |
| --- | --- |
| RNF-005 | The route needs `transcriptions:write`; requests are counted per identity and failed authentications per address. |
| RNF-004 | The address is checked before anything is stored, and again by the engine when it reads it. |
| RNF-007 | The audit entry holds who, what and the `uuid`, never the address or the credential. |
| RNF-009 | The body, the answers and the problems follow `docs/api/openapi.yaml`. |

## Extension points

| Point | Use case |
| --- | --- |
| After step 7 | Includes [Transcribe a medium](../transcribeMedium/README.md) (UC-003). |

## Scenarios

| ID | Path | Expected outcome | Covered by |
| --- | --- | --- | --- |
| S1 | Main flow | `201`, request `queued`, one plan queued, then completed by UC-003 | `tests/integration/transcriptions.spec.ts:62` |
| S2 | A1 and E7 | `201`, `200`, `409 request_uuid_taken`; one plan only | `tests/integration/transcriptions.spec.ts:581` |
| S3 | A2 | One `201`, the others `200` or `409` | `tests/integration/api-edges.spec.ts:94` |
| S4 | E8 | `409 request_uuid_expired` for a tombstone | `tests/integration/request-lifecycle.spec.ts:154` |
| S5 | E5 and E6 | `422 media_host_not_allowed` for another host and for HTTP; `400` for an unknown field and a bad language; nothing stored | `tests/integration/transcriptions.spec.ts:594` |
| S6 | E4 | `413` and `415` as problems | `tests/integration/api-edges.spec.ts:79` |
| S7 | E1 and E3 | Identities counted apart; an address refused before any credential is checked | `tests/integration/rate-limits.spec.ts:36`, `tests/integration/rate-limits.spec.ts:41` |
| S8 | E7 with `transcriptions:read_all` | `409` instead of the request of another requester | `tests/integration/api-edges.spec.ts:117` |
| S9 | Step 2 | Defaults filled, language codes lower-cased | `tests/unit/requests.spec.ts:45`, `tests/unit/requests.spec.ts:53` |
| S10 | Step 2 | Style and longest piece taken; `verbatim` by default; values off the schema refused with `400` without asking the engine | `tests/unit/requests.spec.ts:155`, `tests/integration/transcript-options.spec.ts:119` |
| S11 | Step 2, options the model can do | Checked with the engine, stored and shown in the request | `tests/integration/transcript-options.spec.ts:61` |
| S12 | E9 | `422 option_unsupported` with `allowed` for a piece longer than the clip and for `clean` of a model without it; nothing stored | `tests/integration/transcript-options.spec.ts:97`, `tests/integration/transcript-options.spec.ts:106` |
| S13 | A3 | Taken without the check; the engine refuses it before reading the medium | `tests/integration/transcript-options.spec.ts:125` |

## Specification

Behaviour source of truth: [specification.puml](./specification.puml)

![Specification](./specification.svg)
