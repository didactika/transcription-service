---
title: Transcribe a medium
summary: Every field of a transcription request, what the address of the medium must be like, how to state the languages and how to ask again safely.
order: 20
---

A transcription is asked for with one call, `POST /v1/transcriptions`, which needs the scope `transcriptions:write`. The same body can be sent as an order on the message bus: see [Events and orders](page:guides/events-and-orders).

## The smallest request

Only the address of the medium is required:

```bash
curl -H "authorization: Bearer svk_ingest.…" -H "content-type: application/json" \
  -X POST https://transcription.example.org/v1/transcriptions \
  -d '{ "media": { "url": "https://media.example.org/audio/lesson-01.m4a" } }'
```

The answer is `201 Created` with the transcription in the status `queued`. Its `uuid` is the identifier to use in every later call.

## The whole request

```json
{
  "request": {
    "uuid": "5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11",
    "reference": "batch-2026-12/item-0042",
    "priority": "normal"
  },
  "media": {
    "url": "https://media.example.org/audio/lesson-01.m4a",
    "content_type": "audio/mp4",
    "duration_seconds": 3605.2
  },
  "options": {
    "languages": [],
    "word_timestamps": false,
    "segmentation": { "max_chars": 84, "max_seconds": 6 }
  }
}
```

| Field | Required | Value | Meaning |
|---|---|---|---|
| `request.uuid` | No | A uuid | Identifier of the request, chosen by you. The service creates one when it is left out |
| `request.reference` | No | Text, at most 200 characters | Any text of yours, given back unchanged in every answer and event. No secrets or personal data |
| `request.priority` | No | `high`, `normal` (default) or `low` | Order in the queue |
| `media.url` | Yes | An HTTPS address, at most 4096 characters | Where the medium is |
| `media.content_type` | No | Text, at most 255 characters | The media type, when you know it |
| `media.duration_seconds` | No | A number above 0 | A hint. The service measures the medium itself |
| `options.languages` | No | At most 16 language codes | The languages you expect: see below |
| `options.word_timestamps` | No | `true` or `false` (default) | Keep the time of every word, to read it later |
| `options.segmentation.max_chars` | No | 10 to 1000 | Longest segment, in characters. Default `SEGMENT_MAX_CHARS` (84) |
| `options.segmentation.max_seconds` | No | Above 0, up to 60 | Longest segment, in seconds. Default `SEGMENT_MAX_SECONDS` (6) |
| `options.transcript_mode` | No | `verbatim` (default) or `clean` | Style of the transcript: see below |
| `options.region_max_seconds` | No | Above 0; the model takes 1 to 35 (Cohere Transcribe 2.0) or 1 to 30 (the others) | Longest piece of speech given to the model at once: see below |

The body is checked strictly: a field that is not in this table answers `400 invalid_request`.

## A clean transcript and the length of the pieces

Two options change how the speech is transcribed, not how the result is shaped:

- `transcript_mode`: `verbatim`, the default, writes what is said, with fillers, false starts and repetitions. `clean` leaves them out. Only Cohere Transcribe 2.0, the model of the service by default, writes `clean`.
- `region_max_seconds`: the engine cuts the speech into pieces of at most `REGION_MAX_SECONDS` (28 seconds) and gives the model one piece at a time. This option sets that length for one transcription. The model bounds it by what it hears in one clip: from 1 to 35 seconds for Cohere Transcribe 2.0, from 1 to 30 for Whisper and the other models.

Both are useful to transcribe again a medium whose transcript fell into a repetition loop (a stretch listed in `transcript.review` with `reason: repetition`): a `clean` transcript, in shorter or longer pieces, gives the model another start.

```json
{
  "request": { "reference": "batch-2026-12/item-0042-clean" },
  "media": { "url": "https://media.example.org/audio/lesson-01.m4a" },
  "options": { "languages": ["es"], "transcript_mode": "clean", "region_max_seconds": 20 }
}
```

An option the model cannot do is never ignored: the service answers `422 option_unsupported`, and `allowed` says what may be sent instead. Orders take both options too; a value the model cannot take ends the request with `transcription_failed` and `option_unsupported`, without `allowed`.

## The address of the medium

The engine reads the medium itself, with ffmpeg, from the address you give. It reads only the audio; a video is never downloaded whole.

| The address must | Otherwise |
|---|---|
| Be HTTPS | `422 media_host_not_allowed` |
| Carry no user or password (`https://user:pass@…`) | `422 media_host_not_allowed` |
| Not be a private address or the local machine | `422 media_host_not_allowed` |
| Have a host listed in `MEDIA_ALLOWED_HOSTS`, when the list is not empty | `422 media_host_not_allowed` |
| Stay readable until the plan has read the audio | The request is rejected with `media_access_denied` or `media_unreachable` |
| Point to something with an audio track ffmpeg can read | The request is rejected with `media_unsupported` |
| Last at most `MAX_MEDIA_SECONDS` (12 hours by default) | The request is rejected with `media_too_long` |

An address with a signature that expires is accepted. The audio is read during the plan, and the windows work from the copy in the cache of the engine. If the engine loses that copy, for example because it restarted, it reads the address again. An address that stays readable until the request ends is therefore the safe choice.

Any container format ffmpeg reads is accepted, audio or video.

> [!NOTE]
> The service forgets the address when the request is completed, rejected, failed or canceled. Only its host is kept and shown.

## Stating the languages

| `options.languages` | Effect | Use it when |
|---|---|---|
| `[]` or left out | The engine detects the language of each region among every language it transcribes | You do not know the language |
| `["es"]` | Every region is taken as Spanish. Nothing is detected, which is faster | You know the medium has one language |
| `["es", "en"]` | The engine detects, choosing only among these | You know which languages may appear |

Language codes are written in lower case, as `GET /v1/languages` lists them. See [Languages and regions](page:concepts/languages-and-regions) for how detection works.

State a single language only when you are sure of it: the engine does not check it and gives every region to the model as that language.

## Shaping the segments

A *segment* is one piece of text of the result with its start and end time, the unit of a subtitle. `max_chars` and `max_seconds` set how long one may be. The service prefers to cut at the end of a sentence, at a pause longer than one second or at a comma, and uses the limits only when a sentence does not fit.

| Option | Default | Range | Effect of a larger value |
|---|---|---|---|
| `max_chars` | 84 | 10 to 1000 | Longer pieces of text, fewer segments |
| `max_seconds` | 6 | Above 0, up to 60 | Segments that stay on screen longer |

The limits apply to this request only. The defaults of the service are `SEGMENT_MAX_CHARS` and `SEGMENT_MAX_SECONDS`.

## Priority

Jobs of a `high` request are taken before those of a `normal` one, and those before `low`. Priority orders the queue; it does not interrupt work that has already started.

## Asking again safely

Choose `request.uuid` yourself and keep it. Then, if the call fails on the network and you do not know whether it arrived, send it again with the same `uuid`:

| Situation | Answer |
|---|---|
| The request did not exist | `201` with the new request, `queued` |
| The request already existed and is yours | `200` with the request as it is now. No new work is created |
| The `uuid` was used by another identity | `409 request_uuid_taken` |
| The `uuid` belonged to a request past its retention | `409 request_uuid_expired` |

A request is never restarted by asking again with the same `uuid`. To transcribe again a medium whose request was rejected or failed, send a new request with a new `uuid`.

## Answers

| Status | Code | Meaning |
|---|---|---|
| `201` | | Stored and queued |
| `200` | | The `request.uuid` already existed |
| `400` | `invalid_request` | The body does not match the contract; `detail` names the field |
| `401` | `unauthorized` | No valid credential |
| `403` | `insufficient_scope` | The credential lacks `transcriptions:write` |
| `409` | `request_uuid_taken` | Another identity used this `request.uuid` |
| `409` | `request_uuid_expired` | This `request.uuid` belonged to a transcription past its retention; ask with a new one |
| `422` | `media_host_not_allowed` | The address may not be read |
| `429` | `rate_limited` | Too many requests from this identity |

Next: [Follow and cancel](page:guides/follow-and-cancel).
