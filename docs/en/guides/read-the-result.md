---
title: Read the result
summary: The four formats of a result, every field of the JSON, how segments are cut and timed, how to check the fingerprint and how long a result is kept.
order: 40
---

The result of a transcription exists from the moment its status is `completed` until its retention ends. It is read with one call, which needs the scope `transcriptions:read`:

```http
GET /v1/transcriptions/{uuid}/result?format=json&words=false
```

| Parameter | Values | Default | Meaning |
|---|---|---|---|
| `format` | `json`, `vtt`, `srt`, `text` | `json` | The format of the answer |
| `words` | `true`, `false` | `false` | Add the timed words to the JSON result |

## The formats

| `format` | Content type | What it is | Languages other than the main one |
|---|---|---|---|
| `json` | `application/json` | Everything: languages, segments, fingerprint, metrics and, on demand, words | Each such segment carries `language` |
| `vtt` | `text/vtt` | WebVTT subtitles, the format of web players | Marked with `<lang>` |
| `srt` | `application/x-subrip` | SubRip subtitles, numbered | Not marked |
| `text` | `text/plain` | The text alone, one segment per line | Not marked |

### JSON

```bash
curl -H "$AUTH" "$TR/v1/transcriptions/17938d41-e758-4182-820d-b869657cb73d/result?words=true"
```

```json
{
  "request": { "uuid": "17938d41-e758-4182-820d-b869657cb73d", "reference": "batch-2026-12/item-0043" },
  "transcript": {
    "language": "es",
    "languages": [
      { "language": "es", "speech_seconds": 2496.3, "share": 0.8, "confidence": 0.96, "transcribed": true },
      { "language": "en", "speech_seconds": 624.1, "share": 0.2, "confidence": 0.93, "transcribed": true }
    ],
    "duration_seconds": 3410,
    "segment_count": 3,
    "sha256": "6e3c2615d7ac6821e878b472bbd01fbdf350d302b3f7dca64140033d524a103d",
    "bytes": 264,
    "review": [{ "start_ms": 1833400, "end_ms": 1845100, "reason": "repetition" }],
    "segments": [
      { "start_ms": 1200, "end_ms": 4380, "text": "Bienvenidos a la primera sesión del curso." },
      { "start_ms": 4600, "end_ms": 8120, "text": "Hoy veremos cómo se organiza el material." },
      { "start_ms": 8400, "end_ms": 11900, "text": "Let us start with the reading list.", "language": "en" }
    ],
    "words": [
      { "start_ms": 1250, "end_ms": 1900, "text": "Bienvenidos", "language": "es" },
      { "start_ms": 1900, "end_ms": 2050, "text": "a", "language": "es" }
    ]
  },
  "metrics": { "compute_ms": 87100, "models": { "es": "cohere-transcribe-2.0-nano", "en": "cohere-transcribe-2.0-nano" } },
  "expires_at": "2026-12-18T10:02:05.300Z"
}
```

| Field | Meaning |
|---|---|
| `request.uuid`, `request.reference` | The request the result belongs to |
| `transcript.language` | The main language: the one with most seconds of speech. `null` when the medium holds no speech |
| `transcript.languages` | Every language found. `transcribed: false` marks a language no model covers, whose speech is left out |
| `transcript.duration_seconds` | Length of the medium |
| `transcript.segment_count` | Number of segments |
| `transcript.sha256`, `transcript.bytes` | Fingerprint and size of the segments: see [Check the fingerprint](#check-the-fingerprint) |
| `transcript.segments` | The segments, in order |
| `transcript.review` | Stretches left out of the segments for someone to check, each with `start_ms`, `end_ms` and `reason`. `repetition`: the speech model kept writing the same word or phrase there, the engine decoded the stretch again in two parts and it did again, so its words were dropped and the words around it kept. Empty when nothing was left out; the transcription is completed either way |
| `segments[].start_ms`, `end_ms` | Start and end, in milliseconds from the start of the medium |
| `segments[].text` | The text |
| `segments[].language` | Present only when the segment is not in the main language |
| `transcript.words` | The timed words. Present only with `words=true` |
| `metrics.compute_ms` | Time the engine spent on the windows, in milliseconds |
| `metrics.models` | The model that transcribed each language |
| `expires_at` | When the result will be deleted |

### WebVTT

```bash
curl -H "$AUTH" "$TR/v1/transcriptions/17938d41-e758-4182-820d-b869657cb73d/result?format=vtt"
```

```text
WEBVTT

00:00:01.200 --> 00:00:04.380
Bienvenidos a la primera sesión del curso.

00:00:04.600 --> 00:00:08.120
Hoy veremos cómo se organiza el material.

00:00:08.400 --> 00:00:11.900
<lang en>Let us start with the reading list.</lang>
```

A segment in a language other than the main one is wrapped in a `<lang>` mark with its language code, so that a player or a screen reader can treat it properly. The characters `&`, `<` and `>` of the text are written as `&amp;`, `&lt;` and `&gt;`, as WebVTT requires.

### SubRip

```bash
curl -H "$AUTH" "$TR/v1/transcriptions/17938d41-e758-4182-820d-b869657cb73d/result?format=srt"
```

```text
1
00:00:01,200 --> 00:00:04,380
Bienvenidos a la primera sesión del curso.

2
00:00:04,600 --> 00:00:08,120
Hoy veremos cómo se organiza el material.

3
00:00:08,400 --> 00:00:11,900
Let us start with the reading list.
```

### Plain text

```bash
curl -H "$AUTH" "$TR/v1/transcriptions/17938d41-e758-4182-820d-b869657cb73d/result?format=text"
```

```text
Bienvenidos a la primera sesión del curso.
Hoy veremos cómo se organiza el material.
Let us start with the reading list.
```

## How segments are cut

The words of all the windows are put in order of time and grouped into segments by these rules, in this order:

| Rule | Detail |
|---|---|
| A change of language closes the segment | No segment mixes two languages |
| A segment never exceeds `max_chars` characters or `max_seconds` seconds | When the next word would pass a limit, the segment is closed |
| A pause of more than one second between two words closes the segment | Silence is not covered by a subtitle |
| When a segment must be closed, it is cut after its last comma, semicolon or colon, if there is one in its last two thirds | The rest starts the next segment |
| A word that ends a sentence (`.`, `?`, `!`, `…`) closes the segment | Only when the segment already holds more than a quarter of `max_chars`, so that very short sentences stay together |

## How segments are timed

| Rule | Reason |
|---|---|
| A segment starts 400 ms before its first word | Models tend to mark words slightly late. In the study, the times the default model gave to subtitle starts differed from the reference by a constant 446 ms (median) |
| A segment never starts before the previous one ends | Subtitles do not overlap |
| A segment lasts at least one second when there is room before the next one | A very short subtitle cannot be read |
| A segment ends at least 40 ms before the next one starts | Two segments never touch |

With the model `rumble-2-flash` the times of the words are estimated, not measured by the model: the engine spreads the words of each region over it by their length. Segment times are then less exact.

## The timed words

Words are kept only when the request asked for them with `options.word_timestamps: true`. They are then returned by `words=true`:

| Request asked for `word_timestamps` | `words=true` returns |
|---|---|
| Yes | `transcript.words`, every word with its start, end and language |
| No | An empty `words` list |

Words are read only through the API. They never travel in events.

## Check the fingerprint

`sha256` lets a consumer check that the segments it holds are exactly the ones the service produced, also when they arrived in several events. It is the SHA-256, in hexadecimal, of the *canonical JSON* of the segments:

- an array of objects;
- each object with its keys in the order `start_ms`, `end_ms`, `text`, and `language` only when the segment has one;
- no spaces or line breaks;
- encoded in UTF-8.

`bytes` is the size of that JSON.

```js
import { createHash } from "node:crypto";

function fingerprint(segments) {
  const canonical = segments.map((s) => ({
    start_ms: s.start_ms,
    end_ms: s.end_ms,
    text: s.text,
    ...(s.language === undefined ? {} : { language: s.language }),
  }));
  const json = JSON.stringify(canonical);
  return { sha256: createHash("sha256").update(json).digest("hex"), bytes: Buffer.byteLength(json) };
}
```

For the three segments of the example above this gives `6e3c2615…a103d` and `264`.

## A medium without speech

A medium in which nobody speaks completes normally:

```json
{
  "transcript": {
    "language": null,
    "languages": [],
    "duration_seconds": 184,
    "segment_count": 0,
    "sha256": "4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945",
    "bytes": 2,
    "review": [],
    "segments": []
  }
}
```

## How long a result is kept

A result is kept for `RESULT_RETENTION_HOURS` after the transcription was completed, 168 hours (seven days) by default. `expires_at` gives the exact moment. Canceling a completed transcription does not erase its result.

## Answers

| Status | Code | Meaning |
|---|---|---|
| `200` | | The result |
| `400` | `invalid_request` | A parameter is not valid |
| `401` | `unauthorized` | No valid credential |
| `403` | `insufficient_scope` | The credential lacks `transcriptions:read` |
| `404` | `not_found` | The transcription does not exist, or belongs to another requester |
| `409` | `result_not_ready` | The transcription is not completed: still being worked on, or rejected, failed or canceled |
| `410` | `result_expired` | The result has passed its retention and was deleted |
| `429` | `rate_limited` | Too many requests from this identity |
