---
title: Events and orders
summary: Every order the service takes and every event it publishes, with its routing key, when it is sent, its fields and an example, and the link to the AsyncAPI document.
order: 30
---

The service takes two orders and publishes six events on a topic exchange of RabbitMQ. This page describes each message. The complete contract is the [AsyncAPI document](asset:api/asyncapi.yaml); the guide [Events and orders](page:guides/events-and-orders) shows how to use them.

## Conventions

| Topic | Rule |
|---|---|
| Exchange | `EVENT_EXCHANGE`, `events` by default; a durable topic exchange |
| Routing key | `<EVENT_NAMESPACE>.<name>`; `EVENT_NAMESPACE` is `transcription` by default |
| AMQP `type` | Whoever sends an order sets it to the routing key |
| Order queue | `ORDER_QUEUE`, `transcription.orders` by default, bound with one exact routing key per order |
| Body | JSON in UTF-8, field names in snake_case |
| Envelope | `uuid` and `fired_at` at the root of every message |
| Identity | Events carry `request.uuid` and, when there was one, `request.reference`, and nothing else of the request |
| Size | No message is larger than `EVENT_MAX_BYTES`, 1048576 bytes by default |
| Order | No order between messages is agreed. Consumers compare `fired_at` |
| Identifiers | No identifier of the database ever travels |
| Signature | Optional, in the headers `x-signature-key` and `x-signature` |

## Messages at a glance

| Message | Kind | Routing key | Sent when |
|---|---|---|---|
| `transcribe_media` | Order | `transcription.transcribe_media` | Someone wants a medium transcribed |
| `provide_media` | Order | `transcription.provide_media` | The requester gives the address of a medium asked for with `media_requested` |
| `cancel_transcription` | Order | `transcription.cancel_transcription` | Someone no longer wants it |
| `media_requested` | Event | `transcription.media_requested` | A request ordered without `media.url` reached its turn, or its address stopped opening the medium |
| `language_detected` | Event | `transcription.language_detected` | The plan found the languages of the speech |
| `transcription_started` | Event | `transcription.transcription_started` | The first window started its call to the engine |
| `transcription_completed` | Event | `transcription.transcription_completed` | The assembly stored the result |
| `transcription_failed` | Event | `transcription.transcription_failed` | The request was rejected or failed |
| `transcription_canceled` | Event | `transcription.transcription_canceled` | A cancellation was applied |
| `notification_generated` | Event | `transcription.notification_generated` | A background job ended as failed, or the engine needs an operator |

## The envelope

| Field | Type | Meaning |
|---|---|---|
| `uuid` | uuid | Identifier of this message |
| `fired_at` | Time, ISO 8601 UTC with milliseconds | When it happened |

## Optional headers

Every message, order or event, may carry two AMQP headers with its signature. They are present only when the sender signs its messages: this service does when `EVENT_SIGNING_KEY_FILE` is set.

| Header | Type | Meaning |
|---|---|---|
| `x-signature-key` | 32 hexadecimal characters | Fingerprint of the signing key: the first 16 bytes of the SHA-256 of its raw public key |
| `x-signature` | Text in base64url | Ed25519 signature over the canonical JSON (keys sorted, no spaces) of `{"message_id", "payload", "type"}`: the AMQP `message_id`, the whole body and the AMQP `type` |

```json
{
  "x-signature-key": "a8d36fd8040a341c152ad0cc1e4657c0",
  "x-signature": "Wm9tZS1leGFtcGxlLXNpZ25hdHVyZS1vZi02NC1ieXRlcy1pbi1iYXNlNjR1cmwtZm9ybWF0LWZvci1kb2NzLW9ubHk"
}
```

The service checks the headers of the orders it takes as `EVENT_SIGNATURE_CHECK` says; whoever consumes its events checks them with its public key. A field may also come sealed for its receiver, as `sealed:v1:<fingerprint>:<data>`. The only such field is `media.url` of `transcribe_media`; the events of the service carry none. [Security](page:concepts/security) explains both.

## Orders

### `transcribe_media`

Stores the request and queues its plan. A `request.uuid` already used, also by a request past its retention, creates nothing.

Leave `media.url` out to give it later: the request is queued and, when its turn comes, `media_requested` asks for it.

| Field | Required | Type | Meaning |
|---|---|---|---|
| `request.uuid` | Yes | uuid | Chosen by the requester. It recognises the answer and makes a repeated order create no new work |
| `request.reference` | No | Text, at most 200 characters | Opaque text of the requester, given back unchanged. No secrets or personal data |
| `request.priority` | No | `high`, `normal`, `low` | Orders the queue. Default `normal` |
| `media.url` | Yes | HTTPS address, or that address sealed (`sealed:v1:…`) | Where the medium is. Only hosts of `MEDIA_ALLOWED_HOSTS` are read. A sealed address is opened with `EVENT_ENCRYPTION_KEY_FILE`; with `EVENT_ENCRYPTION_CHECK=require` it must come sealed |
| `media.content_type` | No | Text | Media type, when known |
| `media.duration_seconds` | No | Number | A hint; the service measures the medium |
| `options.languages` | No | List of language codes | Empty: detect among all. One: taken as given. Several: detection chooses among them |
| `options.word_timestamps` | No | Boolean | Keep the time of every word. Default `false` |
| `options.segmentation` | No | `max_chars`, `max_seconds` | Shape of the segments |
| `options.transcript_mode` | No | `verbatim`, `clean` | Style of the transcript. `verbatim` when left out. A model that writes `verbatim` only ends the order with `transcription_failed` and `option_unsupported`, before its medium is read |

An order takes `region_max_seconds` too, with the same bounds as `POST /v1/transcriptions`; a value the model cannot take ends the request with `transcription_failed` and `option_unsupported`.

```json
{
  "uuid": "834247f9-d5d8-483b-91c1-190e8b100840",
  "fired_at": "2026-12-11T09:00:01.000Z",
  "request": { "uuid": "5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11", "reference": "batch-2026-12/item-0042", "priority": "normal" },
  "media": { "url": "https://media.example.org/audio/lesson-01.m4a", "content_type": "audio/mp4", "duration_seconds": 3605.2 },
  "options": { "languages": [], "word_timestamps": false, "segmentation": { "max_chars": 84, "max_seconds": 6 } }
}
```

With two languages expected:

```json
{
  "uuid": "29a09220-05f3-44a7-97a3-742f71698fd9",
  "fired_at": "2026-12-11T10:00:01.000Z",
  "request": { "uuid": "17938d41-e758-4182-820d-b869657cb73d", "reference": "batch-2026-12/item-0043", "priority": "high" },
  "media": { "url": "https://media.example.org/audio/lesson-02.m4a" },
  "options": { "languages": ["es", "en"], "word_timestamps": true }
}
```

| Case | Result |
|---|---|
| A repeated `request.uuid` | No new work |
| An address that may not be read | The request fails at once with `transcription_failed` |
| A body that does not follow the schema, or with text holding NUL characters or broken UTF-16 anywhere (also in fields this version does not know) | Acknowledged and logged, never retried; the inbox records it once, with those characters written as U+FFFD |
| Fields this version does not know, at any level | Left out; the order is taken |
| A signature or a sealed address that does not pass the checks | Acknowledged and logged as rejected, never retried; no event answers it |

### `provide_media`

The address of the medium of a request that was ordered without `media.url` and asked for it with `media_requested`. The request moves straight to `preparing`, ahead of the plans of its priority still waiting for their turn, since its turn had come. `media.url` follows the same rules as in `transcribe_media` (allowed hosts, may come sealed). It is also taken by a request being transcribed that asked for a new address after the previous one expired: its windows go on with it. An order for a request that is not waiting for its medium does nothing; an address that may not be read rejects the request. When several `provide_media` for one request arrive before it takes one, the newest by `fired_at` counts, whatever order they arrive in: an older address changes nothing.

```json
{ "uuid": "4f1d8a2b-7c3e-4d0f-9a2b-3c4d5e6f7a81", "fired_at": "2026-12-11T12:00:02.000Z", "request": { "uuid": "6f2a8b1c-3d4e-4f5a-9b6c-7d8e9f0a1b2c" }, "media": { "url": "https://media.example.org/audio/lesson-03.m4a?expires=1797076800&signature=c2lnbmF0dXJlLWV4YW1wbGU", "content_type": "audio/mp4" } }
```

### `cancel_transcription`

Cancels the request while it is still being worked on: its jobs not started yet are skipped, its windows and the address of its medium are forgotten, the cached audio is released at once and `transcription_canceled` is published. A request that already ended (completed, rejected, failed or canceled) is left as it is, with its result, and nothing is published. A cancellation that arrives before its request leaves the request canceled (history reason `canceled_before_arrival`); one for a request past its retention does nothing.

| Field | Required | Type | Meaning |
|---|---|---|---|
| `request.uuid` | Yes | uuid | The `request.uuid` of the order to cancel |

```json
{
  "uuid": "b56cd760-d3f9-4280-a0d8-e7d1f7f5b4f7",
  "fired_at": "2026-12-11T09:03:09.500Z",
  "request": { "uuid": "ec786b8e-9100-44af-aea7-63057c93d17b" }
}
```

## Events

### `language_detected`

Published once for a request, when the plan has gone through the regions of speech. Not published for a medium without speech.

| Field | Type | Meaning |
|---|---|---|
| `request` | `uuid`, `reference` | The request |
| `language` | Language code | The main language, the same as the first of `languages` |
| `languages` | List, at least one | Languages found, ordered by `speech_seconds` |
| `languages[].language` | Language code | The language |
| `languages[].speech_seconds` | Number | Seconds of speech in it |
| `languages[].share` | Number, 0 to 1 | Part of the speech in it |
| `languages[].confidence` | Number, 0 to 1 | How sure the detection is |

```json
{
  "uuid": "e2e7c064-c934-4ee5-b6b1-ab8a54eb4d5b",
  "fired_at": "2026-12-11T09:00:39.800Z",
  "request": { "uuid": "5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11", "reference": "batch-2026-12/item-0042" },
  "language": "es",
  "languages": [{ "language": "es", "speech_seconds": 3120.4, "share": 1, "confidence": 0.97 }]
}
```

### `transcription_started`

Published when the first window starts its call to the engine, which moves the request to `transcribing`.

| Field | Type | Meaning |
|---|---|---|
| `request` | `uuid`, `reference` | The request |
| `transcription.duration_seconds` | Number | Length of the medium |
| `transcription.speech_seconds` | Number | Seconds of speech |
| `transcription.windows_total` | Whole number, at least 1 | Windows the work was cut into |

```json
{
  "uuid": "6523de1d-ec46-4049-9547-3da874e4b5b6",
  "fired_at": "2026-12-11T09:00:41.120Z",
  "request": { "uuid": "5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11", "reference": "batch-2026-12/item-0042" },
  "transcription": { "duration_seconds": 3605.2, "speech_seconds": 3120.4, "windows_total": 6 }
}
```

### `transcription_completed`

Published by the assembly, with the segments. A result that does not fit in one event is published as several events, its ordered parts.

| Field | Type | Meaning |
|---|---|---|
| `request` | `uuid`, `reference` | The request |
| `transcript.language` | Language code or `null` | Main language; `null` when the medium holds no speech |
| `transcript.languages` | List | The languages found, each with `language`, `speech_seconds`, `share`, `confidence`, `transcribed` |
| `transcript.languages[].transcribed` | Boolean | `false` when no model covers the language: its speech is left out |
| `transcript.duration_seconds` | Number | Length of the medium |
| `transcript.segment_count` | Whole number | Segments of the whole result |
| `transcript.sha256` | 64 hexadecimal characters | SHA-256 of the canonical JSON of the whole list of segments |
| `transcript.bytes` | Whole number | Size of that canonical JSON |
| `transcript.review` | List | Stretches left out of the segments for someone to check, each with `start_ms`, `end_ms` and `reason` (`repetition`: the model looped there and looped again when decoded anew); the same in every part, empty when none was |
| `transcript.part.index` | Whole number, from 0 | Position of this part |
| `transcript.part.count` | Whole number, at least 1 | Number of parts |
| `transcript.segments` | List | The segments of this part, in order: `start_ms`, `end_ms`, `text`, and `language` only when it is not the main language |
| `metrics.duration_ms` | Whole number | Time the work took, from the first window to the assembly |
| `metrics.model` | Text or `null` | The model of the main language |

The whole result in one event:

```json
{
  "uuid": "f56d97bc-0591-4537-9900-492e0a90eb85",
  "fired_at": "2026-12-11T09:02:17.520Z",
  "request": { "uuid": "5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11", "reference": "batch-2026-12/item-0042" },
  "transcript": {
    "language": "es",
    "languages": [{ "language": "es", "speech_seconds": 3120.4, "share": 1, "confidence": 0.97, "transcribed": true }],
    "duration_seconds": 3605.2,
    "segment_count": 2,
    "sha256": "812a1ae9a82f314f31a0a65ff30d265ae94acc2ba73964b1b976e6d6cd0a4acb",
    "bytes": 170,
    "review": [],
    "part": { "index": 0, "count": 1 },
    "segments": [
      { "start_ms": 1200, "end_ms": 4380, "text": "Bienvenidos a la primera sesión del curso." },
      { "start_ms": 4600, "end_ms": 8120, "text": "Hoy veremos cómo se organiza el material." }
    ]
  },
  "metrics": { "duration_ms": 96400, "model": "cohere-transcribe-2.0-nano" }
}
```

A medium without speech:

```json
{
  "uuid": "9cdf740d-cfa6-42d6-a83d-f07e938b60c6",
  "fired_at": "2026-12-11T09:05:02.000Z",
  "request": { "uuid": "3e4f5a6b-7c8d-4e9f-8a0b-1c2d3e4f5a6b" },
  "transcript": {
    "language": null,
    "languages": [],
    "duration_seconds": 184,
    "segment_count": 0,
    "sha256": "4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945",
    "bytes": 2,
    "review": [],
    "part": { "index": 0, "count": 1 },
    "segments": []
  },
  "metrics": { "duration_ms": 3900, "model": null }
}
```

The guide shows [a result in several parts](page:guides/events-and-orders#a-result-in-several-parts) and how to join them.

### `transcription_failed`

Published when a request is rejected or fails: on a failure that cannot be fixed, or when the attempts run out.

| Field | Type | Meaning |
|---|---|---|
| `request` | `uuid`, `reference` | The request |
| `failure.reason_code` | One of the codes of [Errors](page:reference/errors#reasons-a-transcription-fails) | Why |
| `failure.message` | Text | A sentence for a person |
| `failure.retryable` | Boolean | Whether asking again, with a new address and a new `request.uuid`, can work |
| `failure.attempts` | Whole number, from 0 | Attempts of the failing job |
| `failure.side` | `requester`, `service` | Who has to act: `requester` for a rejected request (its address, its medium, its languages), `service` for a failed one (the engine, attempts run out, a result that does not fit in the events) |

```json
{
  "uuid": "f9ed19a0-bdc1-4eb9-8ce7-6583539182ca",
  "fired_at": "2026-12-11T09:00:07.300Z",
  "request": { "uuid": "7a1d2c3b-4e5f-4a6b-8c7d-9e0f1a2b3c4d", "reference": "order-100001" },
  "failure": { "reason_code": "media_access_denied", "message": "The address no longer gives access", "retryable": true, "attempts": 1, "side": "requester" }
}
```

An order whose address may not be read is rejected before any work:

```json
{
  "uuid": "6264e35b-e764-4dbc-bd1b-386de3e8705a",
  "fired_at": "2026-12-11T09:20:00.150Z",
  "request": { "uuid": "1c6f4776-ed01-478a-a626-1cf7ecc1cb8c", "reference": "order-100003" },
  "failure": { "reason_code": "media_host_not_allowed", "message": "The host media.example.net is not in the list of allowed hosts.", "retryable": false, "attempts": 0, "side": "requester" }
}
```

### `transcription_canceled`

Published once a cancellation has been applied.

| Field | Type | Meaning |
|---|---|---|
| `request` | `uuid`, `reference` | The request |

```json
{
  "uuid": "7638f595-8d85-483f-a109-8b2f33fc3652",
  "fired_at": "2026-12-11T09:03:10.000Z",
  "request": { "uuid": "ec786b8e-9100-44af-aea7-63057c93d17b", "reference": "order-100002" }
}
```

### `media_requested`

A request ordered without `media.url` has reached its turn: its status is `awaiting_media`. Answer with `provide_media`. Only `WORKER_PIPELINE_REQUESTS` requests (by default the slots of the engine plus a prepared reserve of as many again) are in the pipeline at once, so a short-lived read grant given now is still valid when the medium is read. Without an answer it is asked again every `MEDIA_REQUEST_TIMEOUT_MS` (10 minutes); after `MEDIA_REQUEST_ATTEMPTS` (3) questions the request is rejected with `media_unreachable`. When the address given stops opening the medium before the engine read it (the grant expired while the request waited for a window, or the engine restarted and has to read it again), a new one is asked for with another `media_requested`, counted among the same `MEDIA_REQUEST_ATTEMPTS`; the last one that does not open rejects the request with `media_access_denied`.

```json
{ "uuid": "5a2e9b3c-8d4f-4e1a-ab3c-4d5e6f7a8b92", "fired_at": "2026-12-11T12:00:00.000Z", "request": { "uuid": "6f2a8b1c-3d4e-4f5a-9b6c-7d8e9f0a1b2c", "reference": "8c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f" }, "attempt": 1 }
```

### `notification_generated`

An alert for operators, published when a queued job of the service ends as failed, or when the engine needs an operator. Each process raises the same engine alert at most once every ten minutes.

| Field | Type | Meaning |
|---|---|---|
| `notification.kind` | Text | `transcription_job_failed`: a job ran out of attempts. `engine_unauthorized`: the engine refuses the token of the service; the jobs wait without failing their requests. `engine_unavailable`: a job has found the engine not answering for longer than `ENGINE_UNAVAILABLE_GRACE_MS`; the jobs keep waiting |
| `notification.severity` | `warning`, `error` | `error` for a failed job |
| `notification.details_version` | Whole number | Version of the shape of `details` |
| `notification.details.job_type` | Text | The kind of job that failed |
| `notification.details.order` | Text | The kind of order, for a job `ORDER_INTAKE` |
| `notification.details.request_uuid` | uuid | The request of the job |
| `notification.details.window` | Whole number | The window, for a window job |
| `notification.details.reason_code` | Text | Why |
| `notification.details.attempts` | Whole number | Attempts made |
| `notification.details.message` | Text | What the engine answered, for an alert of the engine |
| `notification.details.since` | Date and time | When the job first found the engine away, for `engine_unavailable` |

```json
{
  "uuid": "9a76b421-bd29-4f66-bc8a-821005a36844",
  "fired_at": "2026-12-11T09:12:44.010Z",
  "notification": {
    "kind": "transcription_job_failed",
    "severity": "error",
    "details_version": 1,
    "details": { "job_type": "TRANSCRIPTION_WINDOW", "request_uuid": "5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11", "window": 3, "reason_code": "engine_unavailable", "attempts": 10 }
  }
}
```

## What never travels

| Data | Where to read it |
|---|---|
| The address of the medium | Nowhere after the request is closed; only its host, through the API |
| The timed words | `GET /v1/transcriptions/{uuid}/result?words=true` |
| The history of statuses | `GET /v1/transcriptions/{uuid}` |
