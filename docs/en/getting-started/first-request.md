---
title: First request
summary: From a running service to a transcription you can read, with curl, in four steps.
order: 30
---

This page transcribes one medium from start to end. It assumes the service runs as described in [Installation](page:getting-started/installation) and that the host of your medium is in `MEDIA_ALLOWED_HOSTS`.

The examples use invented addresses and identifiers. Replace them with yours.

## 1. Have a key

Every call carries a credential in the `Authorization` header. Use the key printed when you installed the service, or create another one:

```bash
docker compose run --rm --no-deps --entrypoint node api dist/main.keys.js \
  --id ingest --scopes transcriptions:read,transcriptions:write
```

Add the printed entry to the `keys` list of `secrets/keys.json`. The service reads the file again within 30 seconds; no restart is needed.

Set two variables in your shell so that the next commands are short:

```bash
export TR=http://localhost:3000
export AUTH="authorization: Bearer svk_ingest.…"
```

## 2. Ask for the transcription

```bash
curl -H "$AUTH" -H "content-type: application/json" -X POST $TR/v1/transcriptions -d '{
  "request": { "uuid": "5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11", "reference": "batch-2026-12/item-0042", "priority": "normal" },
  "media": { "url": "https://media.example.org/audio/lesson-01.m4a", "content_type": "audio/mp4" },
  "options": { "languages": [], "word_timestamps": false, "segmentation": { "max_chars": 84, "max_seconds": 6 } }
}'
```

Only `media.url` is required. `request.uuid` is an identifier you choose; when you leave it out the service creates one and returns it.

The answer is `201 Created` with the transcription in the status `queued`:

```json
{
  "uuid": "5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11",
  "reference": "batch-2026-12/item-0042",
  "priority": "normal",
  "source": "api",
  "status": "queued",
  "stage": null,
  "waiting_for": "pipeline",
  "media": { "host": "media.example.org", "content_type": "audio/mp4", "requests": 0, "attempt": 0 },
  "options": { "languages": [], "word_timestamps": false, "segmentation": { "max_chars": 84, "max_seconds": 6 } },
  "language": null,
  "languages": [],
  "duration_seconds": null,
  "speech_seconds": null,
  "windows": { "total": 0, "done": 0, "running": 0 },
  "failure": null,
  "history": [{ "status": "queued", "at": "2026-12-11T09:00:01.000Z" }],
  "created_at": "2026-12-11T09:00:01.000Z",
  "started_at": null,
  "finished_at": null
}
```

If the answer is `422` with the code `media_host_not_allowed`, the host of the address is not in `MEDIA_ALLOWED_HOSTS`, or the address is not HTTPS.

## 3. Follow it

```bash
curl -H "$AUTH" $TR/v1/transcriptions/5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11
```

`status` moves through `queued`, `preparing`, `prepared`, `transcribing` and `assembling`. While it is `transcribing`, `windows.done` and `windows.running` of `windows.total` show the progress, and `waiting_for` says what the transcription waits for when nothing is being done for it ([How it works](page:concepts/how-it-works) lists every value). Ask again every few seconds until the status is `completed`:

```json
{
  "uuid": "5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11",
  "reference": "batch-2026-12/item-0042",
  "priority": "normal",
  "source": "api",
  "status": "completed",
  "stage": null,
  "waiting_for": null,
  "media": { "host": "media.example.org", "content_type": "audio/mp4", "requests": 0, "attempt": 1 },
  "options": { "languages": [], "word_timestamps": false, "segmentation": { "max_chars": 84, "max_seconds": 6 } },
  "language": "es",
  "languages": [{ "language": "es", "speech_seconds": 3120.4, "share": 1, "confidence": 0.97, "transcribed": true }],
  "duration_seconds": 3605.2,
  "speech_seconds": 3120.4,
  "windows": { "total": 6, "done": 6, "running": 0 },
  "failure": null,
  "history": [
    { "status": "queued", "at": "2026-12-11T09:00:01.000Z" },
    { "status": "preparing", "at": "2026-12-11T09:00:01.200Z" },
    { "status": "prepared", "at": "2026-12-11T09:00:39.800Z" },
    { "status": "transcribing", "at": "2026-12-11T09:00:41.120Z" },
    { "status": "assembling", "at": "2026-12-11T09:02:17.300Z" },
    { "status": "completed", "at": "2026-12-11T09:02:17.520Z" }
  ],
  "created_at": "2026-12-11T09:00:01.000Z",
  "started_at": "2026-12-11T09:00:41.120Z",
  "finished_at": "2026-12-11T09:02:17.520Z"
}
```

If the status is `rejected` (something about the medium or its address) or `failed` (the service could not finish it), `failure.reason_code` says why. [Errors](page:reference/errors) lists every code.

## 4. Read the result

As subtitles in WebVTT:

```bash
curl -H "$AUTH" "$TR/v1/transcriptions/5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11/result?format=vtt"
```

```text
WEBVTT

00:00:01.200 --> 00:00:04.380
Bienvenidos a la primera sesión del curso.

00:00:04.600 --> 00:00:08.120
Hoy veremos cómo se organiza el material.
```

Or as JSON, which is the default:

```bash
curl -H "$AUTH" "$TR/v1/transcriptions/5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11/result"
```

```json
{
  "request": { "uuid": "5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11", "reference": "batch-2026-12/item-0042" },
  "transcript": {
    "language": "es",
    "languages": [{ "language": "es", "speech_seconds": 3120.4, "share": 1, "confidence": 0.97, "transcribed": true }],
    "duration_seconds": 3605.2,
    "segment_count": 2,
    "sha256": "812a1ae9a82f314f31a0a65ff30d265ae94acc2ba73964b1b976e6d6cd0a4acb",
    "bytes": 170,
    "segments": [
      { "start_ms": 1200, "end_ms": 4380, "text": "Bienvenidos a la primera sesión del curso." },
      { "start_ms": 4600, "end_ms": 8120, "text": "Hoy veremos cómo se organiza el material." }
    ]
  },
  "metrics": { "compute_ms": 87100, "models": { "es": "cohere-transcribe-2.0-nano" } },
  "expires_at": "2026-12-18T09:02:17.520Z"
}
```

A result asked for before the transcription is completed answers `409` with the code `result_not_ready`.

## Next

- [Transcribe a medium](page:guides/transcribe-a-medium) explains every option of the request.
- [Read the result](page:guides/read-the-result) explains every format.
- [Events and orders](page:guides/events-and-orders) shows how to ask and receive the result through the message bus.
