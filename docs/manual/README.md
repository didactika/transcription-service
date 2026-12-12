# User manual

How to use the transcription service, step by step. Every example uses invented
addresses and identifiers; replace them with yours. The full contract, with every field
and answer, is in [`docs/api/openapi.yaml`](../api/openapi.yaml) and
[`docs/api/asyncapi.yaml`](../api/asyncapi.yaml).

All the calls carry a credential:

```bash
export TR=https://transcription.example.org
export AUTH="authorization: Bearer svk_ingest.…"
```

## 1. Ask for a transcription

Give the address of the medium: an HTTPS address that stays readable for a while, on a
host the service is allowed to read (`MEDIA_ALLOWED_HOSTS`). Only the audio is read; the
video is never downloaded whole.

```bash
curl -H "$AUTH" -H "content-type: application/json" -X POST $TR/v1/transcriptions -d '{
  "request": { "uuid": "5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11", "reference": "batch-2026-12/item-0042", "priority": "normal" },
  "media": { "url": "https://media.example.org/audio/lesson-01.m4a" },
  "options": { "languages": [], "word_timestamps": false }
}'
```

- `request.uuid` is yours: keep it to recognise the answer. Leave it out and the service
  creates one. Asking again with the same `uuid` creates no new work and answers `200`
  with the request as it is.
- `request.reference` is any text of yours, up to 200 characters, given back in every
  event. Do not put secrets or personal data in it.
- `request.priority` is `high`, `normal` or `low`: it orders the queue.
- `options.languages`: leave it empty to detect among every language the service has;
  give one to fix it (nothing is detected, which is faster); give several to make the
  detection choose only among them.
- `options.word_timestamps`: keep the timing of every word, to read it later.
- `options.segmentation`: `max_chars` and `max_seconds` of a segment.

The answer is the transcription, `queued`. An address the service may not read answers
`422 media_host_not_allowed` at once.

## 2. Follow it

```bash
curl -H "$AUTH" $TR/v1/transcriptions/5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11
```

`status` goes through `queued`, `planning` (the engine reads the audio and finds the
speech and its languages), `transcribing` (the windows, in parallel; `windows.done` of
`windows.total`), `assembling`, and ends `completed`, `failed` or `canceled`. `history`
lists every step with its time; `languages` lists the languages found, the main one
first, each with its seconds of speech and whether a model transcribed it.

List your transcriptions, newest first, by status or by reference:

```bash
curl -H "$AUTH" "$TR/v1/transcriptions?status=completed&limit=50"
curl -H "$AUTH" "$TR/v1/transcriptions?reference=batch-2026-12/item-0042"
```

Follow `next_cursor` for the next page: `?cursor=<next_cursor>`.

## 3. Read the result

```bash
curl -H "$AUTH" "$TR/v1/transcriptions/5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11/result?format=vtt"
curl -H "$AUTH" "$TR/v1/transcriptions/5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11/result?format=srt"
curl -H "$AUTH" "$TR/v1/transcriptions/5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11/result?format=text"
curl -H "$AUTH" "$TR/v1/transcriptions/5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11/result?words=true"
```

The JSON result has the main language, the list of languages, the segments (each one in
one language, with `language` only when it is not the main one), their fingerprint and,
with `words=true`, the timed words when they were asked for. In WebVTT a segment in
another language is marked `<lang en>…</lang>`.

A result not ready yet answers `409 result_not_ready`; one past
`RESULT_RETENTION_HOURS` answers `410 result_expired`.

## 4. Cancel

```bash
curl -H "$AUTH" -X DELETE $TR/v1/transcriptions/5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11
```

Windows not started yet are skipped, the audio the engine kept is deleted and any result
is erased. Canceling a completed transcription erases its result.

## 5. When it fails

`failure.reason_code` says why, and `failure.retryable` whether asking again can work.

| Code | What happened | What to do |
|---|---|---|
| `media_host_not_allowed` | The address is not HTTPS, has credentials, points to a private network or to a host not allowed | Use an allowed address |
| `media_access_denied` | The address no longer gives access (expired signature…) | Ask again with a new address and a new `request.uuid` |
| `media_unreachable` | Nothing is at the address, or it did not answer after several attempts | Check the address |
| `media_unsupported` | The file has no audio, or ffmpeg cannot read it | Use another file |
| `media_too_long` | Longer than the limit of the engine | Split it |
| `language_unsupported` | No language of the speech has a model | Nothing; a secondary language without a model is only left out |
| `engine_unavailable`, `retries_exhausted` | The engine failed several times | Ask again later; operators get `notification_generated` |

## 6. By orders on the message bus

Everything above can be asked by orders, with the same body plus `uuid` and `fired_at`.
Publish to the exchange `EVENT_EXCHANGE` with the routing key and the AMQP `type`
`<EVENT_NAMESPACE>.transcribe_media` (`transcription.transcribe_media` by default):

```json
{
  "uuid": "834247f9-d5d8-483b-91c1-190e8b100840",
  "fired_at": "2026-12-11T09:00:01.000Z",
  "request": { "uuid": "5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11", "reference": "batch-2026-12/item-0042" },
  "media": { "url": "https://media.example.org/audio/lesson-01.m4a" }
}
```

and bind a queue of yours to the events you want: `transcription.transcription_completed`,
`transcription.transcription_failed`… The result travels inside
`transcription_completed`; a large one comes in several events with
`transcript.part = {index, count}`. Join them by `index` and check the joined segments
against `transcript.sha256`: SHA-256 of the segments written as JSON with the keys in the
order `start_ms`, `end_ms`, `text`, `language` and no spaces.

To cancel, publish `transcription.cancel_transcription` with `request.uuid`. A
cancellation may even arrive before its request: the request will then do nothing.

## 7. Operate it

| Question | Where |
|---|---|
| Is it up? | `GET /health/live`, `GET /health/ready` |
| What is waiting? | `GET /v1/operations/queue`: jobs by type and status, age of the oldest |
| How is it going? | `GET /v1/operations/metrics` (or `Accept: text/plain` for Prometheus): messages, queue, calls to the engine with their average time |
| How much can the engine take? | `GET /v1/operations/engine`: slots, free slots, threads, batch, memory budget, models |
| Which languages? | `GET /v1/languages` |
| What happened to one request? | `GET /v1/transcriptions/{uuid}` with `transcriptions:read_all`: every step, its languages, its failure |

Scale by adding workers and engine slots: windows are independent, so more workers run
more windows at once, as long as the engine has room; when it does not, it answers `429`
and the window waits without spending an attempt. Set `WORKER_CONCURRENCY` so that all
the workers together ask for about as many windows as the engine has slots.

A worker that dies leaves its jobs reserved; another worker takes them again once the
reservation expires (five minutes). Only the windows that were running are repeated.
