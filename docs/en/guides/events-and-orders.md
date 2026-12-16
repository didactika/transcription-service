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

Leave `media.url` out to give it later: the request is queued and, when its turn comes, `media_requested` asks for it.

`request.uuid` and `media.url` are required. The fields are those of [Transcribe a medium](page:guides/transcribe-a-medium), with one difference: in an order `request.uuid` is required, because it is the only way to recognise the events that answer it.

`media.url` may also come sealed for the service, as `sealed:v1:…`, so that only the service can read the address. The section on signing and checking the messages, below, shows how.

| Case | What the service does |
|---|---|
| The order is valid | Stores the request and queues its plan |
| The same `request.uuid` arrives again | Nothing: no new work is created |
| The `request.uuid` belonged to a request past its retention | Nothing: no request is created |
| The address of the medium may not be read | Stores the request as rejected and publishes `transcription_failed` with `media_host_not_allowed`, `attempts: 0` and `side: requester` |
| The body does not follow the contract | Acknowledges the message, writes it to the log and never retries it |

### `provide_media`

The address of the medium of a request that was ordered without `media.url` and asked for it with `media_requested`. The request moves straight to `preparing`, ahead of the plans of its priority still waiting for their turn, since its turn had come. `media.url` follows the same rules as in `transcribe_media` (allowed hosts, may come sealed). It is also taken by a request being transcribed that asked for a new address after the previous one expired: its windows go on with it. An order for a request that is not waiting for its medium does nothing; an address that may not be read rejects the request. When several `provide_media` for one request arrive before it takes one, the newest by `fired_at` counts, whatever order they arrive in: an older address changes nothing.

```json
{ "uuid": "4f1d8a2b-7c3e-4d0f-9a2b-3c4d5e6f7a81", "fired_at": "2026-12-11T12:00:02.000Z", "request": { "uuid": "6f2a8b1c-3d4e-4f5a-9b6c-7d8e9f0a1b2c" }, "media": { "url": "https://media.example.org/audio/lesson-03.m4a?expires=1797076800&signature=c2lnbmF0dXJlLWV4YW1wbGU", "content_type": "audio/mp4" } }
```

### `cancel_transcription`

```json
{
  "uuid": "b56cd760-d3f9-4280-a0d8-e7d1f7f5b4f7",
  "fired_at": "2026-12-11T09:03:09.500Z",
  "request": { "uuid": "ec786b8e-9100-44af-aea7-63057c93d17b" }
}
```

A request still being worked on is canceled: its jobs not started yet are skipped, its windows and the address of its medium are forgotten, the audio kept by the engine is released and the service publishes `transcription_canceled`. A request that already ended (completed, rejected, failed or canceled) is left as it is, with its result, and nothing is published: to get another transcription, order it again with a new `request.uuid`. A cancellation for a request past its retention does nothing.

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
  "failure": { "reason_code": "media_access_denied", "message": "The address no longer gives access", "retryable": true, "attempts": 1, "side": "requester" }
}
```

The codes are explained in [Errors](page:reference/errors). `retryable: true` means that a new order, with a new `request.uuid` and if needed a new address, can work. `side` says who has to act: `requester` when the request was rejected (its address, its medium or its languages), `service` when the service could not finish it. The service does not try the same request again.

### `transcription_canceled`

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

An alert for operators. It is not addressed to the requester. `kind` says what happened: `transcription_job_failed`, a background job ran out of attempts (`details.job_type`, and for an order `details.order` with its kind); `engine_unauthorized`, the engine refuses the token of the service and the jobs wait for an operator; `engine_unavailable`, a job has found the engine not answering for longer than `ENGINE_UNAVAILABLE_GRACE_MS` and keeps waiting. Each process raises the same engine alert at most once every ten minutes.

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

## How an order is taken

The subscriber stores each message in its inbox and records the order in the queue of the worker (`ORDER_INTAKE`), the orders that arrive together with one statement, and only then acknowledges it. The worker applies the recorded orders in batches of up to 200, in one transaction: cancellations first, then `provide_media`, then the new requests. So the queue of the broker empties as fast as orders arrive, and an order that unblocks work (a cancellation, a medium) never waits behind thousands of others.

Each kind of order is applied together, inside a savepoint. When that fails, only its own writes are undone and its orders are applied one by one (the subscriber does the same when it records them: an order the database refuses never takes the others with it): an order that fails is tried again later on its own, counting the attempt and waiting longer each time, while the others are applied. An order that runs out of attempts (`WORKER_MAX_ATTEMPTS`) fails its request with `transcription_failed` (`retries_exhausted`, `side: service`) and raises `notification_generated` with `job_type: ORDER_INTAKE` and `details.order`. When the subscriber stops, it stops taking messages before it writes the orders it holds; it runs a single consumer.

## Order and repetition

The bus does not promise that messages arrive in the order they were sent, or only once. The service is built for that, and a consumer must be too.

| Rule | What it means for you |
|---|---|
| No order between messages is agreed | `transcription_completed` may arrive before `transcription_started`. Decide by `fired_at`, not by arrival |
| A message may arrive twice | Recognise it by its `uuid` and ignore the repetition |
| An order may be sent twice | The service ignores the repetition, by the `uuid` of the message and by `request.uuid` |
| A cancellation may arrive before its request | The service stores the request as canceled (history reason `canceled_before_arrival`); when the order to transcribe arrives it creates no work |
| A cancellation may arrive after its request ended | Nothing changes and nothing is published; the result stays until its retention ends |
| An event is published if and only if its change was saved | Events are written in the same database transaction as the change and sent afterwards by the publisher |

A consumer that keeps, for each request, the `fired_at` of the newest event it applied reaches the same final state whatever the order of arrival.

## When an order cannot be processed

| Situation | What happens |
|---|---|
| The body is not valid, or a text holds NUL characters or broken UTF-16 | The order is acknowledged and logged. It is never retried |
| The body has fields this version does not know, at any level | They are left out and the order is taken, so that a sender may add a field before this service reads it |
| Its signature or a sealed field does not pass the checks | The order is acknowledged and logged as rejected, with the reason. It is never retried, and no event answers it |
| Processing fails for a passing reason, such as the database being down | The order goes to the queue `ORDER_RETRY_QUEUE` (`<ORDER_QUEUE>.retry` by default) and comes back after `ORDER_RETRY_DELAY_MS` (10 seconds by default) |
| It has failed `ORDER_MAX_ATTEMPTS` times (5 by default) | The order goes to the queue `ORDER_DEAD_LETTER_QUEUE` (`<ORDER_QUEUE>.dead` by default) and stays there for an operator to look at |

## Sign and check the messages

Signing the messages and sealing sensitive fields are optional and off by default. [Security](page:concepts/security) explains what each layer protects against; this section shows how to turn them on.

Every service that takes part has two key pairs:

| Key pair | The private key, kept by the service | The public key, given to the others |
|---|---|---|
| Signing, Ed25519 | `EVENT_SIGNING_KEY_FILE`: signs what the service publishes | `EVENT_TRUSTED_KEYS_FILE` of the services that take its messages |
| Encryption, X25519 | `EVENT_ENCRYPTION_KEY_FILE`: opens the fields sealed for the service | `EVENT_RECIPIENT_KEYS_FILE` of the services that seal fields for it |

### Step by step

1. Create the keys of the service. The command writes nothing anywhere; it only prints. `--namespace` is the `EVENT_NAMESPACE` of the service.

   ```bash
   docker run --rm ghcr.io/didactika/transcription-service:1.0.0 node dist/main.keys.js --event-keys --namespace transcription
   ```

   Outside the image, from a built copy, run `node dist/main.keys.js --event-keys --namespace transcription`. It prints four parts:

   ```text
   EVENT_SIGNING_KEY_FILE of transcription (keep it secret):
   -----BEGIN PRIVATE KEY-----
   MC4CAQAwBQYDK2VwBCIEI…
   -----END PRIVATE KEY-----

   Entry for the EVENT_TRUSTED_KEYS_FILE of the services that take its messages (fingerprint 3f9a6c1e…):
   {
     "name": "transcription",
     "public_key": "-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEA…\n-----END PUBLIC KEY-----\n",
     "types": ["transcription.*"]
   }

   EVENT_ENCRYPTION_KEY_FILE of transcription (keep it secret):
   -----BEGIN PRIVATE KEY-----
   MC4CAQAwBQYDK2VuBCIEI…
   -----END PRIVATE KEY-----

   Entry for the EVENT_RECIPIENT_KEYS_FILE of the services that seal fields for it (fingerprint 7c21d0b4…):
   {
     "namespace": "transcription",
     "public_key": "-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VuAyEA…\n-----END PUBLIC KEY-----\n"
   }
   ```

2. Put each part in its place:

   | Printed part | Where it goes |
   |---|---|
   | The signing private key | A file of its own from a secret of the platform, such as `/run/secrets/transcription-service/event-signing.pem`. `EVENT_SIGNING_KEY_FILE` points at it in `api`, `worker` and `subscriber` |
   | The entry for `EVENT_TRUSTED_KEYS_FILE` | The `keys` list of the trusted keys file of every service that consumes the events of this service |
   | The encryption private key | Another file from a secret, such as `/run/secrets/transcription-service/event-encryption.pem`. `EVENT_ENCRYPTION_KEY_FILE` points at it |
   | The entry for `EVENT_RECIPIENT_KEYS_FILE` | The recipient keys file of every requester that sends `transcribe_media`, so that it seals `media.url` |

3. Each requester creates its own keys with its own namespace and gives you the entry of its signing key. Add it to `EVENT_TRUSTED_KEYS_FILE` of this service, and change its `types`: the printed entry lets the key sign the types of its own namespace, which fits the events the requester publishes, but the orders it sends here carry the namespace of this service. List the orders it may send:

   ```json
   {
     "keys": [
       {
         "name": "example-requester",
         "public_key": "-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEAq3Vx…\n-----END PUBLIC KEY-----\n",
         "types": ["transcription.transcribe_media", "transcription.provide_media", "transcription.cancel_transcription"]
       },
       {
         "name": "archive",
         "public_key": "-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEA9kLm…\n-----END PUBLIC KEY-----\n",
         "types": ["transcription.cancel_transcription"]
       }
     ]
   }
   ```

   The recipient keys file of a requester then holds the entry of this service:

   ```json
   {
     "keys": [
       { "namespace": "transcription", "public_key": "-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VuAyEAf2Hc…\n-----END PUBLIC KEY-----\n" }
     ]
   }
   ```

4. Set the variables and restart `api`, `worker` and `subscriber`. Start by checking without refusing unsigned orders:

   ```bash
   EVENT_SIGNING_KEY_FILE=/run/secrets/transcription-service/event-signing.pem
   EVENT_SIGNATURE_CHECK=verify
   EVENT_TRUSTED_KEYS_FILE=/run/secrets/transcription-service/event-trusted-keys.json
   EVENT_ENCRYPTION_KEY_FILE=/run/secrets/transcription-service/event-encryption.pem
   EVENT_ENCRYPTION_CHECK=off
   ```

5. Read the log of the subscriber: a refused order is logged as `Rejected the message <type> <id>: <reason>`. Once every requester signs its orders and seals `media.url`, set `EVENT_SIGNATURE_CHECK=require` and `EVENT_ENCRYPTION_CHECK=require` and restart again.

The events of the service now carry the headers `x-signature-key` and `x-signature`; the [Events reference](page:reference/events) describes them. To change a key later, follow the rotation in [Security](page:concepts/security).

### Signing or sealing without this service's code

A requester written in another language signs and seals as follows:

| Step | How |
|---|---|
| Signature | Ed25519 over the canonical JSON, keys sorted at every level and no spaces, of `{"message_id", "payload", "type"}`: the AMQP property `message_id`, the whole body and the AMQP property `type`. Send it in base64url in `x-signature`, and the fingerprint of the key in `x-signature-key` |
| Fingerprint | The first 16 bytes of the SHA-256 of the raw 32-byte public key, in lower-case hexadecimal |
| Sealed field | A new X25519 key pair for every value; the shared secret with the public key of the receiver; a 32-byte key from HKDF-SHA256 with the new public key followed by the receiver's as salt and `event-field-v1` as info; AES-256-GCM with a 12-byte nonce and, as associated data, the type of the message, a line break and the path of the field (`transcription.transcribe_media` and `media.url`) |
| Sealed value | `sealed:v1:<fingerprint of the receiver's key>:` followed, in base64url, by the new public key, the nonce, the 16-byte tag and the encrypted text, in that order |

The service itself sets the AMQP `message_id` of every message to its `uuid`; doing the same keeps both in step.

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
| `ORDER_MAX_ATTEMPTS` | `5` | `subscriber` | Attempts before an order goes to `ORDER_DEAD_LETTER_QUEUE` |
| `ORDER_RETRY_DELAY_MS` | `10000` | `subscriber` | Wait between attempts |
| `EVENT_SIGNING_KEY_FILE` | | `api`, `worker`, `subscriber` | Ed25519 private key that signs what the service publishes |
| `EVENT_SIGNATURE_CHECK` | `off` | `api`, `worker`, `subscriber` | `off`, `verify` or `require`: how the signatures of orders are checked |
| `EVENT_TRUSTED_KEYS_FILE` | | `api`, `worker`, `subscriber` | Trusted public keys and the types each may sign |
| `EVENT_RECIPIENT_KEYS_FILE` | | `api`, `worker`, `subscriber` | Public keys of the receivers that fields are sealed for |
| `EVENT_ENCRYPTION_KEY_FILE` | | `api`, `worker`, `subscriber` | X25519 private keys that open the fields sealed for the service |
| `EVENT_ENCRYPTION_CHECK` | `off` | `api`, `worker`, `subscriber` | `require` rejects an order whose `media.url` comes in clear |

Give the service its own user on the broker, allowed to publish only in its namespace and to read only its own queues, and use `amqps`. [Security](page:concepts/security) shows the permissions.

The full contract is the [AsyncAPI document](asset:api/asyncapi.yaml). Every message is also described in the [Events reference](page:reference/events).
