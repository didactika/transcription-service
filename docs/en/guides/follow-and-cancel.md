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
  "stage": null,
  "waiting_for": null,
  "media": { "host": "media.example.org", "content_type": "audio/mp4", "requests": 0, "attempt": 1 },
  "options": { "languages": [], "word_timestamps": false, "segmentation": { "max_chars": 84, "max_seconds": 6 } },
  "language": "es",
  "languages": [{ "language": "es", "speech_seconds": 3120.4, "share": 1, "confidence": 0.97, "transcribed": true }],
  "duration_seconds": 3605.2,
  "speech_seconds": 3120.4,
  "windows": { "total": 6, "done": 2, "running": 2 },
  "failure": null,
  "history": [
    { "status": "queued", "at": "2026-12-11T09:00:01.000Z" },
    { "status": "preparing", "at": "2026-12-11T09:00:01.200Z" },
    { "status": "prepared", "at": "2026-12-11T09:00:39.800Z" },
    { "status": "transcribing", "at": "2026-12-11T09:00:41.120Z" }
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
| `stage` | The step within the status, or `null`: `waiting_lane`, `reading`, `reading_again`, `retrying` |
| `waiting_for` | What it waits for, or `null` while something is being done for it: `pipeline`, `requester`, `engine_lane`, `engine_busy`, `engine_outage`, `operator`, `window_slot` |
| `media.host` | The host of the address. The address itself is never shown |
| `media.requests` | How many times the address was asked for with `media_requested` |
| `media.attempt` | How many times the engine started reading the medium, again after losing it included |
| `options` | The options the request was asked with |
| `language` | The main language, once the plan has found it; `null` before |
| `languages` | Every language found, the main one first |
| `duration_seconds` | Length of the medium, once measured |
| `speech_seconds` | Seconds of the medium in which somebody speaks |
| `windows` | Pieces of work: `done` and `running` of `total` |
| `failure` | Why it was rejected or failed, or `null` |
| `history` | Every status the request went through, with its time and, when it matters, its `reason` |
| `created_at` | When the request was stored |
| `started_at` | When the first window started |
| `finished_at` | When it was completed, rejected, failed or canceled |

All the times are those of the database clock, in UTC.

## The statuses

| Status | What happens | Final |
|---|---|---|
| `queued` | The request waits for its turn in the pipeline | No |
| `awaiting_media` | Its turn came and the address of its medium was asked for (orders only) | No |
| `preparing` | The engine reads the medium and finds the speech and its languages | No |
| `prepared` | The medium is cut into windows; none has started yet | No |
| `transcribing` | At least one window has started; the windows are transcribed in parallel | No |
| `assembling` | Every window is done; the segments are formed | No |
| `completed` | The result can be read | Yes |
| `rejected` | Something about the medium or its address keeps it from being transcribed; only the requester can change that | Yes |
| `failed` | The service could not finish it | Yes |
| `canceled` | It was canceled while being worked on | Yes |

`stage` and `waiting_for` say more within a status, for instance `waiting_for: engine_busy` while the windows wait for a free slot of the engine. [How it works](page:concepts/how-it-works) explains every value.

To wait for a result, ask every few seconds and stop at `completed`, `rejected`, `failed` or `canceled`. A client that can receive events does not need to ask: see [Events and orders](page:guides/events-and-orders).

Progress while `transcribing` is `windows.done / windows.total`; `windows.running` says how many windows are being transcribed at that moment. Windows finish in any order, so the figure moves in steps.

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
| `status` | One of the ten statuses | Only the transcriptions in that status |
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

A *cursor* is an opaque mark of where a page ended. To read without skipping or repeating items when new transcriptions arrive while you read, send `cursor` instead of `page` (empty on the first call): the answer carries `pagination.nextCursor` and a `next` link until the last page. `page` with `cursor` answers `400`. By cursor the list is counted once, on its first page, and `total` travels in the cursor; a page by number skips every item before it, so prefer the cursor to walk long lists.

The list holds only your own transcriptions, unless your credential has `transcriptions:read_all`.

## When it fails

```json
{
  "status": "rejected",
  "failure": {
    "reason_code": "media_access_denied",
    "message": "The address no longer gives access",
    "retryable": true,
    "attempts": 1,
    "side": "requester"
  }
}
```

| Field | Meaning |
|---|---|
| `reason_code` | A stable code, safe to test in a program |
| `message` | A sentence for a person |
| `retryable` | Whether asking again, with a new `request.uuid` and if needed a new address, can work |
| `attempts` | How many times the failing job was tried |
| `side` | Who has to act: `requester` for a `rejected` request, `service` for a `failed` one |

| `reason_code` | What happened | What to do |
|---|---|---|
| `media_host_not_allowed` | The address is not HTTPS, has credentials, points to a private network or to a host not allowed | Use an allowed address |
| `media_access_denied` | The address no longer gives access, for example because its signature expired | Ask again with a new address and a new `request.uuid` |
| `media_unreachable` | Nothing is at the address, or it did not answer after several attempts | Check the address |
| `media_unsupported` | The file has no audio, or ffmpeg cannot read it | Use another file |
| `media_too_long` | The medium is longer than the limit of the engine | Split it |
| `language_unsupported` | No language of the speech has a model | Nothing; see [Choose a model](page:guides/choose-a-model) to add languages |
| `engine_unavailable` | The engine did not answer, or failed several times in a row | Ask again later; the operators were alerted |
| `engine_rejected` | The engine refused the call of the service as not valid | Ask again later; the operators were alerted |
| `event_too_large` | The result cannot be cut into events of the largest size the service sends (`EVENT_MAX_BYTES`) | Ask the operators to raise `EVENT_MAX_BYTES`, then ask again |
| `retries_exhausted` | The work was tried as often as allowed | Ask again later; the operators were alerted |

The first six codes make the request `rejected` (`side: requester`); the last four make it `failed` (`side: service`). A rejected or failed request is not tried again by the service. Send a new request with a new `request.uuid`.

## Cancel

```bash
curl -H "$AUTH" -X DELETE $TR/v1/transcriptions/5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11
```

The answer is `202 Accepted` with the transcription as it is after the call.

| Status when canceled | Effect |
|---|---|
| `queued`, `awaiting_media`, `preparing`, `prepared`, `transcribing`, `assembling` | It becomes `canceled`: jobs not started are skipped, the windows and the address of the medium are forgotten, the calls to the engine are closed and the audio kept by the engine is released; `transcription_canceled` is published |
| `completed`, `rejected`, `failed`, `canceled` | Nothing changes: the transcription stays as it ended, with its result, and the answer shows it |

A result is kept until its retention ends; canceling does not erase it.

A canceled request cannot be started again. Send a new request with a new `request.uuid`.

Only the identity that asked for a transcription cancels it. A transcription of another requester answers `404`, also to a credential with `transcriptions:read_all`, which reads it but may not cancel it. Canceling twice, also at once, cancels once.

## Answers

| Status | Code | Meaning |
|---|---|---|
| `200` | | The transcription or the page |
| `202` | | Canceled, or the transcription as it ended when it had ended already |
| `400` | `invalid_request` | A parameter is not valid, for example a `uuid` that is not a uuid |
| `401` | `unauthorized` | No valid credential |
| `403` | `insufficient_scope` | The credential lacks the scope |
| `404` | `not_found` | The transcription does not exist, or belongs to another requester |
| `429` | `rate_limited` | Too many requests from this identity |
