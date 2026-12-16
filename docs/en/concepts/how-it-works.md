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

The service checks the address of the medium: it must be HTTPS, carry no user or password, not be a private address and, when `MEDIA_ALLOWED_HOSTS` is not empty, have a host in that list. Then, in one database transaction, it stores the request with the status `queued` and adds a `TRANSCRIPTION_PLAN` job to the queue. An address that may not be read ends the request at once as `rejected`.

If a request with the same `request.uuid` already exists, nothing new is stored and the existing request is returned. This is what makes asking *idempotent*: a client that is not sure its request arrived can send it again safely. A `request.uuid` whose request has passed its retention is not taken again either (see step 5).

### 2. The plan

A queued request waits for its turn in the *pipeline*: only `WORKER_PIPELINE_REQUESTS` requests (by default the slots of the engine plus a prepared reserve of as many again) are being worked on at once, counting those in `awaiting_media`, `preparing`, `prepared` and `transcribing`. The cap applies to every queued request, asked through the API or by an order, with its medium or without it; requests asked through the API still come first, and one request is let in each time a worker claims a plan. So the next media are asked for and prepared while the slots transcribe, without asking for more addresses than can be read before their grants run out. See [Windows and capacity](page:concepts/windows-and-capacity).

When its turn comes, a request ordered without the address of its medium moves to `awaiting_media` and the requester is asked for it with `media_requested`. When the address arrives with `provide_media`, the request moves straight to `preparing`: it is already in the pipeline and is never held back again.

A worker takes the plan job and moves the request to `preparing`. While the plan waits for a lane of the engine its `stage` is `waiting_lane`; once the engine starts reading the medium it is `reading`. The worker asks the engine to *prepare* the medium. The engine:

1. checks the address again, this time resolving the host and following every redirection;
2. has ffmpeg read only the audio and write it to its cache as 16 kHz mono sound;
3. finds the *regions*, the stretches where somebody speaks;
4. tells the language of each region. See [Languages and regions](page:concepts/languages-and-regions).

With the regions in hand, the worker cuts the speech into *windows*. A window is closed when adding the next region would make it span more than `WINDOW_SECONDS` (600 seconds by default) of the medium. Because the cut always falls between two regions, no word is split and every window can be transcribed on its own. Regions in a language no model covers are left out of the windows.

In one transaction the worker moves the request to `prepared`, stores the windows, queues one `TRANSCRIPTION_WINDOW` job per window and writes the event `language_detected`.

Two special cases end here:

- a medium without speech gets no windows; the request moves straight to `assembling` and the assembly completes it with no segments;
- a medium none of whose languages has a model is rejected with `language_unsupported`.

### 3. The windows

Window jobs are independent: they run in any order, on any worker, several at once. A worker runs as many of them at once as the engine has slots. For each one it sends the regions of the window to the engine, each with its language, and stores the timed words that come back.

The first window to start its call to the engine moves the request to `transcribing` and writes the event `transcription_started`. While a window's call is under way the window is `RUNNING` and counts in `windows.running`. The last window to finish moves the request to `assembling` and queues the `TRANSCRIPTION_ASSEMBLY` job in the same transaction.

The engine runs a limited number of pieces of work at once. When all its *slots* are busy it answers `429`, and the job goes back to the queue for the time the engine asked, without counting as a failed attempt; meanwhile the request says `waiting_for: engine_busy`. See [Windows and capacity](page:concepts/windows-and-capacity).

The engine checks the words of every piece of speech for a *repetition loop*: the same word, or the same group of up to four words, written at least `ENGINE_LOOP_REPEATS` times in a row (10 by default). A model that decodes greedily sometimes falls into one and writes a word hundreds of times. The engine then decodes the piece again in two parts, split where the loop starts; when the parts come out clean, their words are kept. When the loop comes back, its words are left out, the words before and after it are kept, and the stretch is reported in `review`, with `reason: repetition`. The window is stored with its words and that `review`; the request is not failed for it.

### 4. The assembly

The assembly job joins the words of every window in order of time and forms the *segments*: pieces of at most `max_chars` characters and `max_seconds` seconds, cut at sentence ends, pauses longer than one second and commas, and never mixing two languages. Each segment starts 0.4 seconds before its first word, because models tend to mark words slightly late, and never overlaps the next one.

In one transaction it stores the result with its fingerprint, moves the request to `completed`, deletes the windows, forgets the address of the medium, queues a `MEDIA_RELEASE` job and writes the event `transcription_completed`. The result and every part of the event carry `review`: the stretches the engine left out of every window, in time order, or an empty list. A result too large for one event is written as several events, its ordered parts; a result that cannot be cut into events of `EVENT_MAX_BYTES` fails the request with `event_too_large`, once and without trying again.

### 5. Release and retention

The `MEDIA_RELEASE` job tells the engine to delete the audio of the medium from its cache. If that call keeps failing nothing is lost: the engine deletes any audio it has not used for `ENGINE_CACHE_TTL_SECONDS` (six hours by default).

The result is kept for `RESULT_RETENTION_HOURS` (168 hours by default) and the request for `RETENTION_REQUEST_DAYS` (30 days by default) after it finished. A `RETENTION_CLEANUP` job deletes what is past its time. A request deleted this way leaves a *tombstone* (its `uuid`, owner, status and end time) for `RETENTION_TOMBSTONE_DAYS` (365 days by default): an order `transcribe_media` repeated with that `request.uuid` creates nothing, and the API answers `409` with `request_uuid_expired`.

## The statuses of a request

Each status means one thing. In the API they are written in lower case.

| Status | Meaning | Next |
|---|---|---|
| `queued` | Accepted; waits for its turn in the pipeline | `awaiting_media`, `preparing` |
| `awaiting_media` | Its turn came and the requester was asked for the address of its medium with `media_requested` | `preparing` |
| `preparing` | The engine reads the medium and finds the speech and its languages | `prepared`, `assembling` (no speech), `awaiting_media` (the address given stopped opening the medium, orders only) |
| `prepared` | The medium is cut into windows; no window has started yet | `transcribing` |
| `transcribing` | At least one window has started; `windows.done`, `windows.running` and `windows.total` show the progress | `assembling` |
| `assembling` | Every window is done; the segments are being formed | `completed` |
| `completed` | The result exists and can be read until its retention ends | none |
| `rejected` | Ended by the side of the requester: an address that may not be read or no longer opens the medium, a medium that is not acceptable, languages without a model; `failure` says why | none |
| `failed` | Ended by the side of the service: the engine, attempts run out, a result that does not fit in the events; `failure` says why | none |
| `canceled` | A cancellation was applied while the request was being worked on | none |

Any status before `completed` can also end in `rejected`, `failed` or `canceled`. `failure.side` tells the two kinds of failure apart: `requester` for `rejected`, `service` for `failed`.

Within a status, two more fields say what the request is doing:

| `stage` | Meaning |
|---|---|
| `waiting_lane` | In `preparing`: the plan waits for a lane of the engine |
| `reading` | In `preparing`: the engine downloads the medium and finds its speech and languages |
| `reading_again` | In `prepared` or `transcribing`: the engine lost the medium and reads it again |
| `retrying` | The last attempt failed and is tried again later |

| `waiting_for` | The request waits for |
|---|---|
| `pipeline` | Its turn in the pipeline (`WORKER_PIPELINE_REQUESTS`) |
| `requester` | The address of its medium |
| `engine_lane` | A lane of the engine to read the medium |
| `engine_busy` | The engine, which answered that it is full |
| `engine_outage` | The engine, which does not answer |
| `operator` | An operator: the engine refuses the token of the service |
| `window_slot` | A slot of the engine for one of its windows |

Both are null when the status says all there is, or while something is being done for the request.

Every change of status is written, with its time by the database clock, in the `history` of the request. When the reason matters it is written too, from a closed set: `media_requested`, `media_provided`, `media_expired`, `canceled`, `canceled_before_arrival`, or the failure code. One piece of code makes every change, and each change is conditional on the status it expects, so a cancellation and a late job can never overwrite each other.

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

A cancellation, through `DELETE /v1/transcriptions/{uuid}` or the order `cancel_transcription`, moves a request that is still being worked on to `canceled`. Its jobs not started yet are skipped (`details.skippedReason: request_canceled`), its windows and the address of its medium are forgotten, its calls to the engine are closed, the cached audio is released and the event `transcription_canceled` is written. A job of the request that is running finds it canceled when it tries to save, and its work is discarded.

A request that already ended (`completed`, `rejected`, `failed` or `canceled`) is left as it is, with its result, and nothing is published; the API answers `202` with the request as it is. Whoever wants another transcription asks again with a new `request.uuid`.

Orders may arrive in any order. If the order to cancel arrives before the order to transcribe, the service stores a canceled request (history reason `canceled_before_arrival`), so that the order to transcribe creates no work when it arrives. A cancellation for a request past its retention does nothing.

## Failures and restarts

| What fails | What happens |
|---|---|
| A worker dies | Its jobs stay reserved until their *lease* (the reservation, five minutes with the default settings) expires; another worker then takes them, and the lost run counts as an attempt, so a job that keeps stopping its worker fails at `WORKER_MAX_ATTEMPTS`. A late result of the dead worker is discarded: only the worker that holds the lease can write it |
| A job keeps waiting | Every wait is counted from the first one; after six hours of waits the job fails and says what it was waiting for |
| The engine does not answer (connection refused, `502`, `503`, `504`) | The jobs wait without spending attempts as long as it lasts (`waiting_for: engine_outage`). Once a job has waited longer than `ENGINE_UNAVAILABLE_GRACE_MS`, `notification_generated` (`engine_unavailable`) alerts the operators; past the six hours of waits the request fails with `engine_unavailable` |
| The engine refuses the token of the service (`401`, `403`) | The jobs wait for an operator (`waiting_for: operator`) and ask again every minute without spending attempts; `notification_generated` (`engine_unauthorized`) alerts the operators. The requests do not fail for it |
| The engine fails or takes too long | The job is tried again later, each time after a longer wait, and spends an attempt. A call is closed after `ENGINE_TIMEOUT_MS` without a byte or `ENGINE_CALL_DEADLINE_MS` in all, and the engine stops working on it |
| The engine lost the audio of a medium | The medium is read again (`stage: reading_again`) and the window then transcribes; no attempt is spent |
| The engine is full | It answers `429`; the job waits for the time the engine asked and no attempt is spent |
| The engine refuses the call as invalid (`400`, or `422` that may not be retried) | The request ends at once: `rejected` with the code of the engine when it is about the medium, otherwise `failed` with `engine_rejected` |
| The medium cannot be read for now | The job is tried again later |
| The address given in an order stops opening the medium | A new one is asked for with `media_requested`: a request in `preparing` goes back to `awaiting_media`; one in `prepared` or `transcribing` keeps its windows and waits for the address |
| The medium is not acceptable (no audio, access denied, too long, host not allowed) | The request is rejected at once with the matching `reason_code` |
| A job runs out of attempts (`WORKER_MAX_ATTEMPTS`) | The request fails with `engine_unavailable` or `retries_exhausted`, and the event `notification_generated` alerts the operators |
| The result does not fit in events of `EVENT_MAX_BYTES` | The request fails with `event_too_large`, once |
| An order cannot be applied | The other orders of its batch are applied; the failed one is tried again on its own. Out of attempts, it fails its request with `retries_exhausted` and `notification_generated` alerts the operators |
| The message bus is down | Events wait in the outbox until the publisher can send them; orders wait in the bus |
| An order is delivered twice | The inbox and `request.uuid` make it do nothing the second time |
| A cancellation arrives while a job runs | The job finds the status changed when it tries to save and its work is discarded |

A measured example: with twelve transcriptions asked for and the worker and the engine both killed 1.5 seconds later, all twelve completed after the restart, each with exactly one result and one `transcription_completed`, and no saved window was done twice. This was measured with the images of version 1.0.0 and a model without weights, on a workstation with 32 cores.

## Events on the way

| Moment | Event |
|---|---|
| Its turn came and the address of its medium is missing | `media_requested` |
| The plan found the languages | `language_detected` |
| The first window started its call to the engine | `transcription_started` |
| The assembly stored the result | `transcription_completed`, in one or several parts |
| The request was rejected or failed | `transcription_failed` |
| A cancellation was applied | `transcription_canceled` |
| A background job ended as failed, or the engine needs an operator | `notification_generated` |

Events are written to the outbox in the same transaction as the change they tell about, so an event is published if and only if its change was saved. [Events and orders](page:guides/events-and-orders) shows each message.
