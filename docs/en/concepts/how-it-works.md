---
title: How it works
summary: The life of a request from the moment it is asked to the moment its result is deleted, with every status, process and kind of job, and what happens on failures and restarts.
order: 10
---

A transcription is never done as one long task. It is cut into small *jobs* (units of work stored in a queue), and each job can run on any worker and be repeated on its own. This page follows one request through all of them.

## The path of a request

```text
requester ──POST /v1/transcriptions or order transcribe_media──► api / subscriber ──► request + TRANSCRIPTION_PLAN
worker ──TRANSCRIPTION_PLAN──► engine: read the audio, find the speech and its languages
       ──► one TRANSCRIPTION_WINDOW per window of about ten minutes        ──► language_detected
worker ──TRANSCRIPTION_WINDOW (in parallel)──► engine: transcribe its regions ──► transcription_started
worker ──TRANSCRIPTION_ASSEMBLY──► segments, fingerprint, result          ──► transcription_completed
worker ──MEDIA_RELEASE──► engine: delete the cached audio
```

### 1. The request arrives

A request comes through the API (`POST /v1/transcriptions`) or as the order `transcribe_media` read by the subscriber. Both go through the same code, so the same body gives the same result whichever way it arrives.

The service checks the address of the medium: it must be HTTPS, carry no user or password, not be a private address and, when `MEDIA_ALLOWED_HOSTS` is not empty, have a host in that list. Then, in one database transaction, it stores the request with the status `queued` and adds a `TRANSCRIPTION_PLAN` job to the queue.

If a request with the same `request.uuid` already exists, nothing new is stored and the existing request is returned. This is what makes asking *idempotent*: a client that is not sure its request arrived can send it again safely.

### 2. The plan

A worker takes the plan job and moves the request to `planning`. It asks the engine to *prepare* the medium. The engine:

1. checks the address again, this time resolving the host and following every redirection;
2. has ffmpeg read only the audio and write it to its cache as 16 kHz mono sound;
3. finds the *regions*, the stretches where somebody speaks;
4. tells the language of each region. See [Languages and regions](page:concepts/languages-and-regions).

With the regions in hand, the worker cuts the speech into *windows*. A window is closed when adding the next region would make it span more than `WINDOW_SECONDS` (600 seconds by default) of the medium. Because the cut always falls between two regions, no word is split and every window can be transcribed on its own. Regions in a language no model covers are left out of the windows.

In one transaction the worker moves the request to `transcribing`, stores the windows, queues one `TRANSCRIPTION_WINDOW` job per window and writes the event `language_detected`.

Two special cases end here:

- a medium without speech gets no windows; the assembly is queued at once and completes the request with no segments;
- a medium none of whose languages has a model fails with `language_unsupported`.

### 3. The windows

Window jobs are independent: they run in any order, on any worker, several at once. A worker runs as many of them at once as the engine has slots. For each one it sends the regions of the window to the engine, each with its language, and stores the timed words that come back.

The first window to start writes the event `transcription_started`. The last window to finish queues the `TRANSCRIPTION_ASSEMBLY` job.

The engine runs a limited number of pieces of work at once. When all its *slots* are busy it answers `429`, and the job goes back to the queue for the time the engine asked, without counting as a failed attempt. See [Windows and capacity](page:concepts/windows-and-capacity).

### 4. The assembly

The assembly job moves the request to `assembling`, joins the words of every window in order of time and forms the *segments*: pieces of at most `max_chars` characters and `max_seconds` seconds, cut at sentence ends, pauses longer than one second and commas, and never mixing two languages. Each segment starts 0.4 seconds before its first word, because models tend to mark words slightly late, and never overlaps the next one.

In one transaction it stores the result with its fingerprint, moves the request to `completed`, deletes the windows, forgets the address of the medium, queues a `MEDIA_RELEASE` job and writes the event `transcription_completed`. A result too large for one event is written as several events, its ordered parts.

### 5. Release and retention

The `MEDIA_RELEASE` job tells the engine to delete the audio of the medium from its cache. If that call keeps failing nothing is lost: the engine deletes any audio it has not used for `ENGINE_CACHE_TTL_SECONDS` (six hours by default).

The result is kept for `RESULT_RETENTION_HOURS` (168 hours by default) and the request for `RETENTION_REQUEST_DAYS` (30 days by default) after it finished. A `RETENTION_CLEANUP` job deletes what is past its time.

## The statuses of a request

| Status | Meaning | Next |
|---|---|---|
| `queued` | Stored; its plan waits for a worker | `planning`, `canceled` |
| `planning` | The engine reads the audio and finds the speech and its languages | `transcribing`, `failed`, `canceled` |
| `transcribing` | Its windows are being transcribed; `windows.done` of `windows.total` shows the progress | `assembling`, `failed`, `canceled` |
| `assembling` | The segments are being formed | `completed`, `failed`, `canceled` |
| `completed` | The result exists and can be read until its retention ends | `canceled` (which erases the result) |
| `failed` | The request could not be completed; `failure` says why | `canceled` |
| `canceled` | A cancellation was applied; nothing is left of the work | none |

Every change of status is written, with its time by the database clock, in the `history` of the request. One piece of code makes every change, and each change is conditional on the status it expects, so a cancellation and a late job can never overwrite each other.

## The jobs

| Job | Runs | At once per worker | What it does |
|---|---|---|---|
| `TRANSCRIPTION_PLAN` | Once per request | `WORKER_PLAN_CONCURRENCY` (2) | Prepares the medium in the engine, plans the windows |
| `TRANSCRIPTION_WINDOW` | Once per window | The slots of the engine | Transcribes the regions of one window |
| `TRANSCRIPTION_ASSEMBLY` | Once per request | 2 | Forms the segments, stores and publishes the result |
| `MEDIA_RELEASE` | Once per prepared medium | 2 | Asks the engine to delete the cached audio |
| `RETENTION_CLEANUP` | Every `RETENTION_INTERVAL_MS`, one per kind of record | 1 | Deletes records past their retention |

Jobs of a request take the priority of the request: `high` before `normal` before `low`. A request asked for through the API goes before every request that arrived as an order on the bus, whatever their priorities; work already running is not stopped, the next free slot goes to it.

## Cancellation

A cancellation, through `DELETE /v1/transcriptions/{uuid}` or the order `cancel_transcription`, moves the request to `canceled` from any other status. The windows are deleted, the release of the audio is queued, any stored result is erased and the event `transcription_canceled` is written. Jobs of the request that are still in the queue find it canceled and do nothing.

Orders may arrive in any order. If the order to cancel arrives before the order to transcribe, the service stores a canceled request, so that the order to transcribe creates no work when it arrives.

## Failures and restarts

| What fails | What happens |
|---|---|
| A worker dies | Its jobs stay reserved until their *lease* (the reservation, five minutes with the default settings) expires; another worker then takes them, and the lost run counts as an attempt, so a job that keeps stopping its worker fails at `WORKER_MAX_ATTEMPTS`. A late result of the dead worker is discarded: only the worker that holds the lease can write it |
| A job keeps waiting | Every wait is counted from the first one; after six hours of waits the job fails and says what it was waiting for |
| The engine dies or restarts | The calls fail and the jobs are tried again later, each time after a longer wait. A window whose audio the engine lost has the medium prepared again and then transcribes |
| The engine is full | It answers `429`; the job waits for the time the engine asked and no attempt is spent |
| The medium cannot be read for now | The job is tried again later |
| The medium is not acceptable (no audio, access denied, too long, host not allowed) | The request fails at once with the matching `reason_code` |
| A job runs out of attempts (`WORKER_MAX_ATTEMPTS`) | The request fails with `engine_unavailable` or `retries_exhausted`, and the event `notification_generated` alerts the operators |
| The message bus is down | Events wait in the outbox until the publisher can send them; orders wait in the bus |
| An order is delivered twice | The inbox and `request.uuid` make it do nothing the second time |
| A cancellation arrives while a job runs | The job finds the status changed when it tries to save and its work is discarded |

A measured example: with twelve transcriptions asked for and the worker and the engine both killed 1.5 seconds later, all twelve completed after the restart, each with exactly one result and one `transcription_completed`, and no saved window was done twice. This was measured with the images of version 1.0.0 and a model without weights, on a workstation with 32 cores.

## Events on the way

| Moment | Event |
|---|---|
| The plan found the languages | `language_detected` |
| The first window started | `transcription_started` |
| The assembly stored the result | `transcription_completed`, in one or several parts |
| The request failed | `transcription_failed` |
| A cancellation was applied | `transcription_canceled` |
| A background job ended as failed | `notification_generated` |

Events are written to the outbox in the same transaction as the change they tell about, so an event is published if and only if its change was saved. [Events and orders](page:guides/events-and-orders) shows each message.
