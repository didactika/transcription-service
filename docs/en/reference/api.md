---
title: API
summary: Every endpoint of the HTTP API, with its method, path, scope, parameters and answers, grouped by topic, and the link to the OpenAPI document.
order: 20
---

The service has one HTTP API, version 1. This page lists every endpoint. The complete contract, with every schema and example, is the [OpenAPI document](asset:api/openapi.yaml).

## Conventions

| Topic | Rule |
|---|---|
| Base address | The value of `PUBLIC_BASE_URL`, for example `https://transcription.example.org` |
| Credential | `Authorization: Bearer <service key or token>` on every route except the health routes |
| Scopes | Each endpoint asks for one scope; see the tables |
| Bodies | JSON, `content-type: application/json`. Fields that are not in the contract are refused |
| Identifiers | Every identifier is a `uuid`. No identifier of the database is ever returned |
| Times | ISO 8601 in UTC, by the database clock |
| Lists | HAL, as @didactika/prisma-autoread writes it: `page`, `limit` or `cursor` in; `data`, `pagination` and `_links` out |
| Errors | `application/problem+json` with a stable `code`. See [Errors](page:reference/errors) |
| Rate limit | `RATE_LIMIT_PER_MINUTE` requests per minute and identity, and failed authentications per minute and address, then `429 rate_limited`. The health routes are not limited |
| Visibility | A requester sees only its own requests unless it has `transcriptions:read_all`, which reads the others but never cancels them |
| Text | Free texts may not hold NUL characters nor broken UTF-16 (half of a surrogate pair): `400 invalid_request` |

Every endpoint that needs a credential can also answer `401 unauthorized`, `403 insufficient_scope` and `429 rate_limited`. The tables below list only the other answers.

## Endpoints at a glance

| Method | Path | Scope | What it does |
|---|---|---|---|
| `POST` | `/v1/transcriptions` | `transcriptions:write` | Ask for a transcription |
| `GET` | `/v1/transcriptions` | `transcriptions:read` | List transcriptions, newest first |
| `GET` | `/v1/transcriptions/{uuid}` | `transcriptions:read` | Read a transcription: status, history, languages and failure |
| `DELETE` | `/v1/transcriptions/{uuid}` | `transcriptions:write` | Cancel a transcription still being worked on |
| `GET` | `/v1/transcriptions/{uuid}/result` | `transcriptions:read` | Read the result in JSON, WebVTT, SubRip or plain text |
| `GET` | `/v1/languages` | `transcriptions:read` | The languages the service transcribes, each with its model |
| `GET` | `/v1/operations/engine` | `operations:read` | The capacity of the speech engine |
| `GET` | `/v1/openapi.json`, `/v1/openapi.yaml` | `transcriptions:read` | The contract of this HTTP API (OpenAPI 3.1) |
| `GET` | `/v1/asyncapi.json`, `/v1/asyncapi.yaml` | `transcriptions:read` | The contract of the messages of the service (AsyncAPI 3.0) |
| `GET` | `/v1/operations/queue` | `operations:read` | Work waiting and in progress, by job type |
| `GET` | `/v1/operations/metrics` | `operations:read` | Metrics of the service |
| `GET` | `/health/live` | None | The process is up |
| `GET` | `/health/ready` | None | The process can serve |

## Transcriptions

### Ask for a transcription

```http
POST /v1/transcriptions
```

Stores the request and queues its plan in one transaction. The body is the same as the order `transcribe_media` without its envelope.

| Body field | Required | Type | Meaning |
|---|---|---|---|
| `request.uuid` | No | uuid | Chosen by the requester; the service creates one when left out |
| `request.reference` | No | Text, at most 200 characters | Opaque text of the requester, given back unchanged. No secrets or personal data |
| `request.priority` | No | `high`, `normal`, `low` | Default `normal` |
| `media.url` | Yes | Address, at most 4096 characters | An HTTPS address readable for a while |
| `media.content_type` | No | Text, at most 255 characters | Media type, when known |
| `media.duration_seconds` | No | Number above 0 | A hint; the service measures the medium |
| `options.languages` | No | List of at most 16 language codes | Empty: detect among all. One: taken as given. Several: detection chooses among them |
| `options.word_timestamps` | No | Boolean | Keep the time of every word. Default `false` |
| `options.segmentation.max_chars` | No | Whole number, 10 to 1000 | Default `SEGMENT_MAX_CHARS` |
| `options.segmentation.max_seconds` | No | Number above 0, up to 60 | Default `SEGMENT_MAX_SECONDS` |
| `options.transcript_mode` | No | `verbatim`, `clean` | Style of the transcript. `verbatim` (default) keeps fillers, false starts and repetitions; `clean` leaves them out. Only Cohere Transcribe 2.0 writes `clean` |
| `options.region_max_seconds` | No | Number above 0, up to 600 | Longest piece of speech the engine gives its model at once. Default the `REGION_MAX_SECONDS` of the engine (28). The model bounds it: 1 to 35 for Cohere Transcribe 2.0, 1 to 30 for the others |

```json
{
  "request": { "uuid": "5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11", "reference": "batch-2026-12/item-0042", "priority": "normal" },
  "media": { "url": "https://media.example.org/audio/lesson-01.m4a", "content_type": "audio/mp4" },
  "options": { "languages": [], "word_timestamps": false, "segmentation": { "max_chars": 84, "max_seconds": 6 } }
}
```

| Answer | Meaning |
|---|---|
| `201` | The transcription, `queued` |
| `200` | The `request.uuid` already existed: the transcription as it is, with no new work |
| `400 invalid_request` | The body does not match the contract |
| `409 request_uuid_taken` | Another requester already used this `request.uuid`, also when the caller has `transcriptions:read_all` |
| `409 request_uuid_expired` | This `request.uuid` belonged to a transcription past its retention; ask with a new one |
| `413 payload_too_large` | The body is larger than `BODY_LIMIT_BYTES` |
| `415 unsupported_media_type` | The body is not `application/json` |
| `422 media_host_not_allowed` | The address of the medium may not be read |
| `422 option_unsupported` | The model of the engine cannot do `transcript_mode` or `region_max_seconds`; `allowed` says what may be sent instead. Nothing is stored |

A `transcript_mode` other than `verbatim`, or a `region_max_seconds`, is checked with the engine before the transcription is stored. When the model cannot do it, the answer says what it can, for the languages of the request (every model of the engine when the request names none):

```json
{
  "type": "https://transcription.example.org/problems/option-unsupported",
  "title": "Unprocessable request",
  "status": 422,
  "detail": "The model cannot write a clean transcript; it writes verbatim.",
  "code": "option_unsupported",
  "allowed": { "transcript_mode": ["verbatim"], "region_max_seconds": { "min": 1, "max": 30 } }
}
```

This is the only answer that lists what a model can do. When the engine does not answer the check, the transcription is taken, and the engine checks the options again before it reads the medium: if it cannot do them, the transcription ends `rejected` with `option_unsupported`, never transcribed with other options.

The same `request.uuid` asked for several times at once creates one transcription: one answer is `201`, the others of the same requester `200` and those of another requester `409`.

Guide: [Transcribe a medium](page:guides/transcribe-a-medium).

### List transcriptions

```http
GET /v1/transcriptions?page=1&limit=50&status=completed&reference=batch-2026-12/item-0042
```

| Query parameter | Type | Meaning |
|---|---|---|
| `page` | Whole number from 1 in decimal digits, default 1 | The page; not with `cursor` |
| `limit` | Whole number, 1 to 200, in decimal digits, default 50 | Size of the page |
| `cursor` | Text | The `pagination.nextCursor` of the previous page; not with `page`. A cursor altered by hand answers `400` |
| `status` | One of the statuses | Only the transcriptions in this status |
| `reference` | Text, at most 200 characters | Only the transcriptions with this `request.reference` |

| Answer | Meaning |
|---|---|
| `200` | HAL: `data`, the transcriptions newest first; `pagination`, with `page`, `limit`, `total`, `totalPages`, `hasNext`, `hasPrev` and, by cursor, `nextCursor`; `_links`, with `self`, `first`, `last`, `prev` and `next` by page, or `self` and `next` by cursor |
| `400 invalid_request` | A parameter is not valid, or `page` comes with `cursor` |

By cursor the list is counted once, on its first page (`cursor=` empty), and `total` travels in the cursor. Prefer it to walk long lists: a page by number skips every item before it.

### Read a transcription

```http
GET /v1/transcriptions/{uuid}
```

| Answer | Meaning |
|---|---|
| `200` | The transcription |
| `400 invalid_request` | `uuid` is not a uuid |
| `404 not_found` | It does not exist, or belongs to another requester |

The transcription object:

| Field | Type | Meaning |
|---|---|---|
| `uuid` | uuid | The `request.uuid` |
| `reference` | Text or `null` | The text of the requester |
| `priority` | `high`, `normal`, `low` | Order in the queue |
| `source` | `api`, `order` | How the request arrived |
| `status` | `queued`, `awaiting_media`, `preparing`, `prepared`, `transcribing`, `assembling`, `completed`, `rejected`, `failed`, `canceled` | Where the request is |
| `stage` | `waiting_lane`, `reading`, `reading_again`, `retrying` or `null` | The step within the status |
| `waiting_for` | `pipeline`, `requester`, `engine_lane`, `engine_busy`, `engine_outage`, `operator`, `window_slot` or `null` | What it waits for; `null` while something is being done for it |
| `media.host` | Text | The host of the address. The address is never shown |
| `media.content_type` | Text or `null` | The media type given |
| `media.requests` | Whole number | Times the address was asked for with `media_requested` |
| `media.attempt` | Whole number | Times the engine started reading the medium, again after losing it included |
| `options` | Object | The options of the request |
| `language` | Text or `null` | The main language, once the plan has found it |
| `languages` | List | Each with `language`, `speech_seconds`, `share`, `confidence`, `transcribed` |
| `duration_seconds` | Number or `null` | Length of the medium |
| `speech_seconds` | Number or `null` | Seconds of speech |
| `windows.total`, `windows.done`, `windows.running` | Whole numbers | Progress; `running` counts the windows whose call to the engine is under way |
| `failure` | Object or `null` | `reason_code`, `message`, `retryable`, `attempts`, `side` (`requester` for `rejected`, `service` for `failed`) |
| `history` | List | Each status with `at` and, when there is one, `reason`: `media_requested`, `media_provided`, `media_expired`, `canceled`, `canceled_before_arrival` or a failure code |
| `created_at` | Time | When the request was stored |
| `started_at` | Time or `null` | When the first window started |
| `finished_at` | Time or `null` | When it was completed, rejected, failed or canceled |

Guide: [Follow and cancel](page:guides/follow-and-cancel).

### Cancel a transcription

```http
DELETE /v1/transcriptions/{uuid}
```

The same as the order `cancel_transcription`. A transcription still being worked on is canceled: its jobs not started yet are skipped, its windows and the address of its medium are forgotten and the cached audio is released at once. A transcription that already ended (completed, rejected, failed or canceled) is left as it is, with its result, and the answer shows it.

| Answer | Meaning |
|---|---|
| `202` | The transcription, `canceled`, or as it ended when it had ended already |
| `400 invalid_request` | `uuid` is not a uuid |
| `404 not_found` | It does not exist, or belongs to another requester, also when the caller has `transcriptions:read_all` |

Canceled several times, also at once, a transcription is canceled once and `transcription_canceled` is published once.

### Read the result

```http
GET /v1/transcriptions/{uuid}/result?format=vtt&words=false
```

| Query parameter | Values | Default | Meaning |
|---|---|---|---|
| `format` | `json`, `vtt`, `srt`, `text` | `json` | Format of the answer |
| `words` | `true`, `false` | `false` | Add the timed words to the JSON result |

| Answer | Content type | Meaning |
|---|---|---|
| `200` | `application/json`, `text/vtt`, `application/x-subrip` or `text/plain` | The result |
| `400 invalid_request` | | A parameter is not valid |
| `404 not_found` | | The transcription does not exist, or belongs to another requester |
| `409 result_not_ready` | | The transcription is not completed |
| `410 result_expired` | | The result has passed its retention and was deleted |

The JSON result:

| Field | Type | Meaning |
|---|---|---|
| `request.uuid`, `request.reference` | uuid, text or `null` | The request |
| `transcript.language` | Text or `null` | Main language; `null` when the medium holds no speech |
| `transcript.languages` | List | The languages found |
| `transcript.duration_seconds` | Number | Length of the medium |
| `transcript.segment_count` | Whole number | Number of segments |
| `transcript.sha256` | 64 hexadecimal characters | SHA-256 of the canonical JSON of the segments |
| `transcript.bytes` | Whole number | Size of that canonical JSON |
| `transcript.review` | List | Stretches left out of the segments for someone to check, each with `start_ms`, `end_ms` and `reason` (`repetition`: the model looped there); empty when none was |
| `transcript.segments` | List | Each with `start_ms`, `end_ms`, `text` and, when it is not the main language, `language` |
| `transcript.words` | List | With `words=true`: each with `start_ms`, `end_ms`, `text`, `language` |
| `metrics.compute_ms` | Whole number | Time the engine spent on the windows |
| `metrics.models` | Object | The model of each language |
| `expires_at` | Time | When the result is deleted |

Guide: [Read the result](page:guides/read-the-result).

## Engine

### List the languages

```http
GET /v1/languages
```

```json
{
  "items": [
    { "language": "en", "model": "cohere-transcribe-2.0-nano" },
    { "language": "es", "model": "cohere-transcribe-2.0-nano" },
    { "language": "ru", "model": "whisper-large-v3-turbo" }
  ]
}
```

| Answer | Meaning |
|---|---|
| `200` | The languages the service transcribes, in alphabetical order, each with its model |
| `503 engine_unavailable` | The engine does not answer now |

### Read the capacity of the engine

```http
GET /v1/operations/engine
```

| Field | Type | Meaning |
|---|---|---|
| `device` | Text | Where the models run; `cpu` |
| `cores` | Whole number | Cores the engine counts |
| `slots` | Whole number | Pieces of work the engine runs at once |
| `slots_free` | Whole number | Slots free now |
| `prepare_slots`, `prepare_slots_free` | Whole number | Media analysed at once, apart from the slots, and how many of those lanes are free |
| `downloads`, `downloads_free` | Whole number | Media downloaded at once, apart from the slots, and how many of those lanes are free |
| `threads_per_slot` | Whole number | Threads of each piece of work |
| `batch_size` | Whole number | Regions given to a model together |
| `memory_budget_bytes` | Whole number | Memory the engine plans for |
| `media_prepared` | Whole number | Media whose audio is in the cache |
| `model` | Text | The main model |
| `language_model` | Text | The model that tells the languages |
| `language_routes` | Object | Languages sent to another model |
| `models` | List | Every model picked, with the languages it transcribes in this engine |

| Answer | Meaning |
|---|---|
| `200` | The capacity now |
| `503 engine_unavailable` | The engine does not answer now |

## Contracts

The service serves its own contracts, so that a client, a gateway or a documentation portal reads them from the deployment it is going to call. They are the files kept in `docs/api` of the repository, in JSON or in YAML.

### `GET /v1/openapi.json` and `GET /v1/openapi.yaml`

`200` with the OpenAPI 3.1 document of this API. Its `servers` is the address of this deployment (`PUBLIC_BASE_URL`), so a tool that loads it calls the service it was read from.

### `GET /v1/asyncapi.json` and `GET /v1/asyncapi.yaml`

`200` with the AsyncAPI 3.0 document: the orders the service takes and the events it publishes.

The four routes ask for the scope `transcriptions:read`: whoever may read from the service may read its contracts. They answer `404` when the deployment does not carry the documents (`CONTRACTS_DIR`).

## Operations

### Read the queue

```http
GET /v1/operations/queue
```

`200` with `types`, one entry per job type: `type`, `pending`, `processing`, `retrying`, `failed`, `oldest_pending_seconds`. Finished jobs are not counted, and the counts are reused for five seconds.

### Read the metrics

```http
GET /v1/operations/metrics
```

`200` with the figures of the last hour: `messaging` (`window_seconds`, `published`, `consumed`, `retried`, `dead_lettered`, `reconnections`), `queue` (`pending`, `processing`, `failed`) and `engine_calls` (a list with `operation`, `total`, `failed`, `average_ms`).

With the header `Accept: text/plain` the answer is the same figures in the Prometheus text format.

Guide: [Operations](page:guides/operations).

### Health

```http
GET /health/live
GET /health/ready
```

| Route | `200` | `503` |
|---|---|---|
| `/health/live` | `{"status": "ok"}` | Not used |
| `/health/ready` | `{"status": "ok", "checks": {"database": "ok"}}` | `{"status": "unavailable", "checks": {"database": "unavailable"}}` |

## Headers of every answer

| Header | Value |
|---|---|
| `cache-control` | `no-store` |
| `x-content-type-options` | `nosniff` |
| `referrer-policy` | `no-referrer` |
| `content-security-policy` | `default-src 'none'; frame-ancestors 'none'` |

## The interface of the engine

The engine has an interface of its own, `engine/v1`, used only by the control plane, with the shared token. It is not part of the public API and is not reachable from outside. It is listed here to help read logs and metrics.

| Method | Path | What it does |
|---|---|---|
| `GET` | `/engine/v1/health` | `200` once the main model and the language model are loaded; `503` while loading. Needs no token |
| `GET` | `/engine/v1/capacity` | The plan and the models |
| `POST` | `/engine/v1/options` | Checks the options of a request, `{languages, transcript_mode, region_max_seconds}`, against the models of its languages: `204`, or `422 option_unsupported` with `allowed` |
| `POST` | `/engine/v1/media` | Prepares a medium: checks the options first, then reads its audio, finds its regions (no longer than `region_max_seconds` when given) and their languages |
| `POST` | `/engine/v1/media/{id}/windows` | Transcribes regions of a prepared medium in `transcript_mode` (`verbatim` when left out); answers the words, the model of each language and `review`, the stretches left out after a repetition loop |
| `DELETE` | `/engine/v1/media/{id}` | Deletes the audio of a medium |
| `GET` | `/metrics` | Counters of the engine since its start, among them the repetition loops found, recovered and cut |
