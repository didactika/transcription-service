---
title: Events and orders
summary: How to ask for and cancel transcriptions through the message bus and consume the events of the service, with routing keys, a full example of every message and the rules on order.
order: 70
---

Everything the API does when asking and canceling can also be done through a *message bus*, a system that carries messages between programs without them calling each other. The service uses RabbitMQ. This guide shows how to send it orders and how to consume what it publishes.

Two kinds of message exist:

| Kind | Direction | Meaning |
|---|---|---|
| *Order* | You → the service | A request to do something: transcribe, cancel |
| *Event* | The service → whoever listens | A fact that has already happened in the service |

With orders and events a client never needs the API: the result itself travels in an event.

## What must be running

| Requirement | Detail |
|---|---|
| `EVENTS_ENABLED=true` | Otherwise the service writes no events |
| `RABBITMQ_URL` | The address of the broker, `amqp://` or `amqps://` |
| The `publisher` process | Sends the events |
| The `subscriber` process | Reads the orders. Not needed if you only consume events and ask through the API |

In the Compose setup these are started by the `events` profile. See [Installation](page:getting-started/installation).

## Names and routing

RabbitMQ delivers a message according to its *routing key*, a text label, through an *exchange*, the point messages are published to. The service uses one *topic exchange*, which delivers each message to the queues bound to its routing key.

| Setting | Default | Meaning |
|---|---|---|
| `EVENT_EXCHANGE` | `events` | The topic exchange of orders and events |
| `EVENT_NAMESPACE` | `transcription` | Prefix of every routing key |
| `ORDER_QUEUE` | `transcription.orders` | The queue the subscriber reads the orders from |

The routing key of a message is `<EVENT_NAMESPACE>.<name>`. With the defaults:

| Message | Kind | Routing key |
|---|---|---|
| `transcribe_media` | Order | `transcription.transcribe_media` |
| `cancel_transcription` | Order | `transcription.cancel_transcription` |
| `language_detected` | Event | `transcription.language_detected` |
| `transcription_started` | Event | `transcription.transcription_started` |
| `transcription_completed` | Event | `transcription.transcription_completed` |
| `transcription_failed` | Event | `transcription.transcription_failed` |
| `transcription_canceled` | Event | `transcription.transcription_canceled` |
| `notification_generated` | Event | `transcription.notification_generated` |

Every message is JSON and has two fields at its root, the *envelope*:

| Field | Meaning |
|---|---|
| `uuid` | Identifier of this message |
| `fired_at` | When it happened, in ISO 8601 UTC with milliseconds |

Events name their request only by `request.uuid` and, when it had one, `request.reference`. No message is larger than `EVENT_MAX_BYTES` (1 MiB by default).

## Send an order

Publish to the exchange with:

- the routing key of the order;
- the AMQP property `type` set to the same routing key;
- a JSON body with the envelope and the same fields the API takes.

### `transcribe_media`

```json
{
  "uuid": "834247f9-d5d8-483b-91c1-190e8b100840",
  "fired_at": "2026-12-11T09:00:01.000Z",
  "request": { "uuid": "5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11", "reference": "batch-2026-12/item-0042", "priority": "normal" },
  "media": { "url": "https://media.example.org/audio/lesson-01.m4a", "content_type": "audio/mp4", "duration_seconds": 3605.2 },
  "options": { "languages": [], "word_timestamps": false, "segmentation": { "max_chars": 84, "max_seconds": 6 } }
}
```

`request.uuid` and `media.url` are required. The fields are those of [Transcribe a medium](page:guides/transcribe-a-medium), with one difference: in an order `request.uuid` is required, because it is the only way to recognise the events that answer it.

| Case | What the service does |
|---|---|
| The order is valid | Stores the request and queues its plan |
| The same `request.uuid` arrives again | Nothing: no new work is created |
| The address of the medium may not be read | Stores the request as failed and publishes `transcription_failed` with `media_host_not_allowed` and `attempts: 0` |
| The body does not follow the contract | Acknowledges the message, writes it to the log and never retries it |

### `cancel_transcription`

```json
{
  "uuid": "b56cd760-d3f9-4280-a0d8-e7d1f7f5b4f7",
  "fired_at": "2026-12-11T09:03:09.500Z",
  "request": { "uuid": "ec786b8e-9100-44af-aea7-63057c93d17b" }
}
```

Windows that have not started are skipped; the audio kept by the engine and any stored result are deleted. The service publishes `transcription_canceled`.

## Consume the events

Declare a queue of your own, bind it to the exchange with the routing keys you want, and consume it. To receive every event of the service, bind with `transcription.*`.

### `language_detected`

Published once per request, when the plan has found the languages of the speech. Not published for a medium without speech.

```json
{
  "uuid": "1db273dc-18a2-426f-bccf-4d4b9a321c78",
  "fired_at": "2026-12-11T10:00:38.200Z",
  "request": { "uuid": "17938d41-e758-4182-820d-b869657cb73d", "reference": "batch-2026-12/item-0043" },
  "language": "es",
  "languages": [
    { "language": "es", "speech_seconds": 2496.3, "share": 0.8, "confidence": 0.96 },
    { "language": "en", "speech_seconds": 624.1, "share": 0.2, "confidence": 0.93 }
  ]
}
```

`language` is the main language. `languages` is ordered by seconds of speech; more than one entry means the medium holds several languages.

### `transcription_started`

Published when a worker starts the first window.

```json
{
  "uuid": "6523de1d-ec46-4049-9547-3da874e4b5b6",
  "fired_at": "2026-12-11T09:00:41.120Z",
  "request": { "uuid": "5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11", "reference": "batch-2026-12/item-0042" },
  "transcription": { "duration_seconds": 3605.2, "speech_seconds": 3120.4, "windows_total": 6 }
}
```

### `transcription_completed`

Published by the assembly, with the result.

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
    "part": { "index": 0, "count": 1 },
    "segments": [
      { "start_ms": 1200, "end_ms": 4380, "text": "Bienvenidos a la primera sesión del curso." },
      { "start_ms": 4600, "end_ms": 8120, "text": "Hoy veremos cómo se organiza el material." }
    ]
  },
  "metrics": { "duration_ms": 96400, "model": "cohere-transcribe-2.0-nano" }
}
```

| Field | Meaning |
|---|---|
| `transcript.language`, `languages` | The main language and every language found. `null` and an empty list for a medium without speech |
| `transcript.segment_count` | Segments of the whole result, not of this part |
| `transcript.sha256`, `bytes` | Fingerprint and size of the whole list of segments |
| `transcript.part` | Position of this event among the parts of the result |
| `transcript.segments` | The segments of this part, in order |
| `metrics.duration_ms` | Time the work took, from the first window to the assembly |
| `metrics.model` | The model of the main language; `null` for a medium without speech |

The timed words never travel in an event. Read them through the API.

### `transcription_failed`

```json
{
  "uuid": "f9ed19a0-bdc1-4eb9-8ce7-6583539182ca",
  "fired_at": "2026-12-11T09:00:07.300Z",
  "request": { "uuid": "7a1d2c3b-4e5f-4a6b-8c7d-9e0f1a2b3c4d", "reference": "order-100001" },
  "failure": { "reason_code": "media_access_denied", "message": "The address no longer gives access", "retryable": true, "attempts": 1 }
}
```

The codes are explained in [Errors](page:reference/errors). `retryable: true` means that a new order, with a new `request.uuid` and if needed a new address, can work. The service does not try the same request again.

### `transcription_canceled`

```json
{
  "uuid": "7638f595-8d85-483f-a109-8b2f33fc3652",
  "fired_at": "2026-12-11T09:03:10.000Z",
  "request": { "uuid": "ec786b8e-9100-44af-aea7-63057c93d17b", "reference": "order-100002" }
}
```

### `notification_generated`

An alert for operators: a background job of the service ended as failed. It is not addressed to the requester.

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

## A result in several parts

A long result may not fit in one event. The service then publishes several `transcription_completed` events for the same request. Each one repeats the description of the whole result and carries its own run of segments:

```json
{
  "uuid": "c1e2f6f3-dd7d-4f0f-b0aa-25172d323c81",
  "fired_at": "2026-12-11T13:41:10.000Z",
  "request": { "uuid": "7e9da412-2210-4f4f-a9aa-9cb56ba79f0c", "reference": "batch-2026-12/item-0107" },
  "transcript": {
    "language": "es",
    "languages": [
      { "language": "es", "speech_seconds": 31896.4, "share": 0.8, "confidence": 0.96, "transcribed": true },
      { "language": "en", "speech_seconds": 7974.1, "share": 0.2, "confidence": 0.93, "transcribed": true }
    ],
    "duration_seconds": 43200,
    "segment_count": 18240,
    "sha256": "4c15577f5ef2946bc81eed0e0cab522a0a25d6d83a8d693b53cb39a221c7904e",
    "bytes": 2411530,
    "part": { "index": 1, "count": 3 },
    "segments": [
      { "start_ms": 14402100, "end_ms": 14405800, "text": "Seguimos con la segunda parte de la sesión." },
      { "start_ms": 14406000, "end_ms": 14409300, "text": "Let us look at the second example.", "language": "en" }
    ]
  },
  "metrics": { "duration_ms": 1052000, "model": "cohere-transcribe-2.0-nano" }
}
```

To rebuild the result:

1. Keep every part of a `request.uuid` until you hold `part.count` of them. Parts may arrive in any order.
2. Join their `segments` in the order of `part.index`, from 0.
3. Check that the number of segments is `segment_count`.
4. Compute the fingerprint of the joined list and compare it with `sha256`. [Read the result](page:guides/read-the-result#check-the-fingerprint) shows how.

A result that fits in one event has `part: { "index": 0, "count": 1 }`, so the same code handles both cases.

## Order and repetition

The bus does not promise that messages arrive in the order they were sent, or only once. The service is built for that, and a consumer must be too.

| Rule | What it means for you |
|---|---|
| No order between messages is agreed | `transcription_completed` may arrive before `transcription_started`. Decide by `fired_at`, not by arrival |
| A message may arrive twice | Recognise it by its `uuid` and ignore the repetition |
| An order may be sent twice | The service ignores the repetition, by the `uuid` of the message and by `request.uuid` |
| A cancellation may arrive before its request | The service stores the request as canceled; when the order to transcribe arrives it creates no work |
| An event is published if and only if its change was saved | Events are written in the same database transaction as the change and sent afterwards by the publisher |

A consumer that keeps, for each request, the `fired_at` of the newest event it applied reaches the same final state whatever the order of arrival.

## When an order cannot be processed

| Situation | What happens |
|---|---|
| The body is not valid | The order is acknowledged and logged. It is never retried |
| Processing fails for a passing reason, such as the database being down | The order goes to the queue `<ORDER_QUEUE>.retry` and comes back after `ORDER_RETRY_DELAY_MS` (10 seconds by default) |
| It has failed `ORDER_MAX_ATTEMPTS` times (5 by default) | The order goes to the queue `<ORDER_QUEUE>.dead` and stays there for an operator to look at |

## Settings

| Variable | Default | Process | Meaning |
|---|---|---|---|
| `EVENTS_ENABLED` | `true` | All | Write events to the outbox |
| `EVENT_NAMESPACE` | `transcription` | All | Prefix of the routing keys |
| `EVENT_MAX_BYTES` | `1048576` | All | Largest event |
| `RABBITMQ_URL` | | `publisher`, `subscriber` | The broker |
| `EVENT_EXCHANGE` | `events` | `publisher`, `subscriber` | The topic exchange |
| `PUBLISH_INTERVAL_MS` | `2000` | `publisher` | How often the outbox is read |
| `PUBLISH_BATCH_SIZE` | `100` | `publisher` | Events sent per reading |
| `ORDER_QUEUE` | `transcription.orders` | `subscriber` | Queue of the orders |
| `ORDER_PREFETCH` | `16` | `subscriber` | Orders taken from the bus at once |
| `ORDER_MAX_ATTEMPTS` | `5` | `subscriber` | Attempts before an order goes to `.dead` |
| `ORDER_RETRY_DELAY_MS` | `10000` | `subscriber` | Wait between attempts |

Give the service its own user on the broker, allowed to publish only in its namespace and to read only its own queues, and use `amqps`.

The full contract is the [AsyncAPI document](asset:api/asyncapi.yaml). Every message is also described in the [Events reference](page:reference/events).
