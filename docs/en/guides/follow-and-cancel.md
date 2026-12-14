---
title: Follow and cancel
summary: How to read the status, progress and history of a transcription, list transcriptions with filters and pages, understand a failure and cancel.
order: 30
---

Once a transcription is asked for, three calls tell you how it goes and one stops it. Reading needs the scope `transcriptions:read`; canceling needs `transcriptions:write`.

The examples use these two shell variables:

```bash
export TR=https://transcription.example.org
export AUTH="authorization: Bearer svk_ingest.…"
```

## Read one transcription

```bash
curl -H "$AUTH" $TR/v1/transcriptions/5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11
```

```json
{
  "uuid": "5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11",
  "reference": "batch-2026-12/item-0042",
  "priority": "normal",
  "source": "api",
  "status": "transcribing",
  "media": { "host": "media.example.org", "content_type": "audio/mp4" },
  "options": { "languages": [], "word_timestamps": false, "segmentation": { "max_chars": 84, "max_seconds": 6 } },
  "language": "es",
  "languages": [{ "language": "es", "speech_seconds": 3120.4, "share": 1, "confidence": 0.97, "transcribed": true }],
  "duration_seconds": 3605.2,
  "speech_seconds": 3120.4,
  "windows": { "total": 6, "done": 2 },
  "failure": null,
  "history": [
    { "status": "queued", "at": "2026-12-11T09:00:01.000Z" },
    { "status": "planning", "at": "2026-12-11T09:00:01.200Z" },
    { "status": "transcribing", "at": "2026-12-11T09:00:39.800Z" }
  ],
  "created_at": "2026-12-11T09:00:01.000Z",
  "started_at": "2026-12-11T09:00:41.120Z",
  "finished_at": null
}
```

| Field | Meaning |
|---|---|
| `uuid` | The `request.uuid` |
| `reference` | Your text, or `null` |
| `priority` | `high`, `normal` or `low` |
| `source` | `api` when it was asked through the API, `order` when it came from the message bus |
| `status` | Where the request is: see the next table |
| `media.host` | The host of the address. The address itself is never shown |
| `options` | The options the request was asked with |
| `language` | The main language, once the plan has found it; `null` before |
| `languages` | Every language found, the main one first |
| `duration_seconds` | Length of the medium, once measured |
| `speech_seconds` | Seconds of the medium in which somebody speaks |
| `windows` | Pieces of work: `done` of `total` |
| `failure` | Why it failed, or `null` |
| `history` | Every status the request went through, with its time |
| `created_at` | When the request was stored |
| `started_at` | When the first window started |
| `finished_at` | When it was completed, failed or canceled |

All the times are those of the database clock, in UTC.

## The statuses

| Status | What happens | Final |
|---|---|---|
| `queued` | The request waits for a worker | No |
| `planning` | The engine reads the audio and finds the speech and its languages | No |
| `transcribing` | The windows are transcribed in parallel | No |
| `assembling` | The segments are formed | No |
| `completed` | The result can be read | Yes |
| `failed` | It could not be completed | Yes |
| `canceled` | It was canceled | Yes |

To wait for a result, ask every few seconds and stop at `completed`, `failed` or `canceled`. A client that can receive events does not need to ask: see [Events and orders](page:guides/events-and-orders).

Progress while `transcribing` is `windows.done / windows.total`. Windows finish in any order, so the figure moves in steps.

## List transcriptions

```bash
curl -H "$AUTH" "$TR/v1/transcriptions?status=completed&limit=50"
curl -H "$AUTH" "$TR/v1/transcriptions?reference=batch-2026-12/item-0042"
```

| Parameter | Value | Meaning |
|---|---|---|
| `page` | From 1, default 1 | The page |
| `limit` | 1 to 200, default 50 | Size of the page |
| `cursor` | The `pagination.nextCursor` of the previous answer | Next page, read by cursor instead of by page |
| `status` | One of the seven statuses | Only the transcriptions in that status |
| `reference` | Text, at most 200 characters | Only the transcriptions with exactly that `request.reference` |

The answer is HAL, as @didactika/prisma-autoread writes it: `data`, the transcriptions newest first; `pagination`; and `_links`:

```json
{
  "data": [
    {
      "uuid": "5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11",
      "reference": "batch-2026-12/item-0042",
      "status": "completed"
    }
  ],
  "pagination": { "page": 1, "limit": 50, "total": 1, "totalPages": 1, "hasNext": false, "hasPrev": false },
  "_links": {
    "self": { "href": "https://transcription.example.org/v1/transcriptions?reference=batch-2026-12/item-0042" },
    "first": { "href": "https://transcription.example.org/v1/transcriptions?reference=batch-2026-12/item-0042&page=1&limit=50" },
    "last": { "href": "https://transcription.example.org/v1/transcriptions?reference=batch-2026-12/item-0042&page=1&limit=50" }
  }
}
```

Each item has every field of a transcription; the example shows only three. `pagination` has `page`, `limit`, `total`, `totalPages`, `hasNext` and `hasPrev`. To read everything, follow `_links.next` until it is gone, or ask for any page with `page`; the links keep the filters.

A *cursor* is an opaque mark of where a page ended. To read without skipping or repeating items when new transcriptions arrive while you read, send `cursor` instead of `page` (empty on the first call): the answer carries `pagination.nextCursor` and a `next` link until the last page. `page` with `cursor` answers `400`.

The list holds only your own transcriptions, unless your credential has `transcriptions:read_all`.

## When it fails

```json
{
  "status": "failed",
  "failure": {
    "reason_code": "media_access_denied",
    "message": "The address no longer gives access",
    "retryable": true,
    "attempts": 1
  }
}
```

| Field | Meaning |
|---|---|
| `reason_code` | A stable code, safe to test in a program |
| `message` | A sentence for a person |
| `retryable` | Whether asking again, with a new `request.uuid` and if needed a new address, can work |
| `attempts` | How many times the failing job was tried |

| `reason_code` | What happened | What to do |
|---|---|---|
| `media_host_not_allowed` | The address is not HTTPS, has credentials, points to a private network or to a host not allowed | Use an allowed address |
| `media_access_denied` | The address no longer gives access, for example because its signature expired | Ask again with a new address and a new `request.uuid` |
| `media_unreachable` | Nothing is at the address, or it did not answer after several attempts | Check the address |
| `media_unsupported` | The file has no audio, or ffmpeg cannot read it | Use another file |
| `media_too_long` | The medium is longer than the limit of the engine | Split it |
| `language_unsupported` | No language of the speech has a model | Nothing; see [Choose a model](page:guides/choose-a-model) to add languages |
| `engine_unavailable`, `retries_exhausted` | The engine failed several times in a row | Ask again later; the operators were alerted |

A failed request is not tried again by the service. Send a new request with a new `request.uuid`.

## Cancel

```bash
curl -H "$AUTH" -X DELETE $TR/v1/transcriptions/5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11
```

The answer is `202 Accepted` with the transcription in the status `canceled`.

| Status when canceled | Effect |
|---|---|
| `queued`, `planning`, `transcribing`, `assembling` | Windows not started are skipped; the words already transcribed and the audio kept by the engine are deleted |
| `completed` | The result is erased |
| `failed` | Whatever was left is erased |
| `canceled` | Nothing changes |

Canceling is also the way to erase a result before its retention ends. After a cancellation, `GET …/result` answers `409 result_not_ready`.

A canceled request cannot be started again. Send a new request with a new `request.uuid`.

## Answers

| Status | Code | Meaning |
|---|---|---|
| `200` | | The transcription or the page |
| `202` | | Canceled |
| `400` | `invalid_request` | A parameter is not valid, for example a `uuid` that is not a uuid |
| `401` | `unauthorized` | No valid credential |
| `403` | `insufficient_scope` | The credential lacks the scope |
| `404` | `not_found` | The transcription does not exist, or belongs to another requester |
| `429` | `rate_limited` | Too many requests from this identity |
