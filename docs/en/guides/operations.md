---
title: Operations
summary: How to check the health of the service, read its queue and metrics, find what happened to a request, understand the logs and the retention of data, and what to watch and alert on.
order: 100
---

This guide is for whoever keeps the service running day to day. The calls under `/v1/operations` need a credential with the scope `operations:read`; the health routes need none.

```bash
export TR=https://transcription.example.org
export AUTH="authorization: Bearer svk_monitoring.…"
```

## Where to look

| Question | Where |
|---|---|
| Is it up? | `GET /health/live`, `GET /health/ready` |
| What is waiting? | `GET /v1/operations/queue` |
| How is it going? | `GET /v1/operations/metrics` |
| How much can the engine take? | `GET /v1/operations/engine` |
| Which languages? | `GET /v1/languages` |
| What happened to one request? | `GET /v1/transcriptions/{uuid}`, with `transcriptions:read_all` to see the requests of every requester |

## Health

| Route | Answers `200` when | Use it as |
|---|---|---|
| `GET /health/live` | The API process runs | Liveness check: restart the process when it fails |
| `GET /health/ready` | The API can reach the database | Readiness check: send traffic only when it passes |

```json
{ "status": "ok", "checks": { "database": "ok" } }
```

When the database does not answer, `/health/ready` answers `503`:

```json
{ "status": "unavailable", "checks": { "database": "unavailable" } }
```

The engine has its own health route, `GET /engine/v1/health`, reachable only inside the network of the service. It answers `503` with `{"status": "loading"}` until the main model and the language model are in memory, then `200`. The Kubernetes base uses it as start-up and readiness check of the engine.

The worker, the subscriber and the publisher listen on no port. Their health shows in the queue and in the metrics.

## The queue

```bash
curl -H "$AUTH" $TR/v1/operations/queue
```

```json
{
  "types": [
    { "type": "TRANSCRIPTION_PLAN", "pending": 1, "processing": 2, "retrying": 0, "failed": 0, "oldest_pending_seconds": 4 },
    { "type": "TRANSCRIPTION_WINDOW", "pending": 18, "processing": 4, "retrying": 1, "failed": 0, "oldest_pending_seconds": 95 }
  ]
}
```

| Field | Meaning |
|---|---|
| `type` | The kind of job: `ORDER_INTAKE`, `TRANSCRIPTION_PLAN`, `TRANSCRIPTION_WINDOW`, `TRANSCRIPTION_ASSEMBLY`, `MEDIA_RELEASE` or `RETENTION_CLEANUP` |
| `pending` | Jobs waiting for a worker |
| `processing` | Jobs a worker holds now |
| `retrying` | Jobs that failed and wait to be tried again |
| `failed` | Jobs that ended as failed |
| `oldest_pending_seconds` | How long the oldest waiting job has waited |

Only the jobs that wait, run or failed are counted; finished and skipped jobs are left out. The counts are reused for five seconds, so a scrape every few seconds reads the queue once.

How to read it:

| What you see | What it means |
|---|---|
| `pending` of `TRANSCRIPTION_WINDOW` high and steady, `oldest_pending_seconds` growing | More work arrives than the engine does. Normal during a peak; a sizing matter if it never goes down |
| `processing` above zero for a long time and nothing completes | A worker died holding jobs. They are taken again when their reservation expires, after five minutes |
| `pending` of `TRANSCRIPTION_PLAN` steady while windows run | Requests wait for their turn in the pipeline (`waiting_for: pipeline`). Normal: at most `WORKER_PIPELINE_REQUESTS` are worked on at once |
| `retrying` growing | Calls to the engine fail. Look at the engine |
| `failed` growing | Jobs run out of attempts. Each one also produced a `notification_generated` event |

## Metrics

```bash
curl -H "$AUTH" $TR/v1/operations/metrics
```

```json
{
  "messaging": { "window_seconds": 3600, "published": 120, "consumed": 40, "retried": 0, "dead_lettered": 0, "reconnections": 0 },
  "queue": { "pending": 18, "processing": 6, "failed": 0 },
  "engine_calls": [
    { "operation": "transcribe", "total": 64, "retrying": 1, "failed": 2, "average_ms": 41250 }
  ]
}
```

The figures cover the last hour.

| Field | Meaning |
|---|---|
| `messaging.published` | Events sent to the message bus |
| `messaging.consumed` | Orders read from the message bus |
| `messaging.retried` | Messages tried again |
| `messaging.dead_lettered` | Orders that ran out of attempts and went to the queue `ORDER_DEAD_LETTER_QUEUE` |
| `messaging.reconnections` | Times the connection to the broker was made again |
| `queue.pending`, `processing`, `failed` | Jobs of every type together |
| `engine_calls[].operation` | What the service asked the engine (for example `transcribe`): one entry per operation |
| `engine_calls[].total`, `retrying`, `failed` | Calls to the engine changed in the last hour, how many are still being retried and how many failed for good |
| `engine_calls[].average_ms` | Average time of a call to the engine |

### Prometheus

The same figures in the text format Prometheus reads, with the header `Accept: text/plain`:

```bash
curl -H "$AUTH" -H "accept: text/plain" $TR/v1/operations/metrics
```

```text
service_queue_pending 18
service_engine_calls_last_hour{operation="transcribe"} 64
```

| Metric | Meaning |
|---|---|
| `service_messages_published_last_hour`, `…_consumed_…`, `…_retried_…`, `…_dead_lettered_…`, `…_reconnections_…` | The messaging figures |
| `service_queue_pending`, `service_queue_processing`, `service_queue_failed` | The queue |
| `service_engine_calls_last_hour{operation="…"}` | Calls to the engine |
| `service_engine_calls_retrying_last_hour{operation="…"}` | Calls to the engine being retried |
| `service_engine_calls_failed_last_hour{operation="…"}` | Failed calls to the engine |
| `service_engine_call_average_ms{operation="…"}` | Average time of a call |

The scrape needs the bearer credential.

### The engine's own counters

The engine serves counters since its start at `GET /metrics`, on its internal port and with the engine token. They are reachable only from inside the network of the service.

| Counter | Meaning |
|---|---|
| `speech_engine_media_prepared_total` | Media prepared |
| `speech_engine_windows_total` | Windows transcribed |
| `speech_engine_refused_full_total` | Calls refused because every slot was busy |
| `speech_engine_failures_total` | Calls that failed |
| `speech_engine_audio_seconds_total` | Seconds of audio read |
| `speech_engine_speech_seconds_total` | Seconds of speech transcribed |
| `speech_engine_compute_seconds_total` | Seconds spent working |
| `speech_engine_slots`, `speech_engine_slots_free` | Slots and free slots |
| `speech_engine_prepare_slots_free`, `speech_engine_downloads_free` | Free lanes to analyse and to download media, apart from the slots |
| `speech_engine_media_cached` | Media whose audio is in the cache |
| `speech_engine_abandoned_total` | Work stopped because its caller hung up, for instance past `ENGINE_CALL_DEADLINE_MS`; not a failure |
| `speech_engine_loops_found_total` | Repetition loops of the model found in the words of a piece: the same word or group of words repeated at least `ENGINE_LOOP_REPEATS` times |
| `speech_engine_loops_recovered_total` | Loops that went away when their piece was decoded again in two parts |
| `speech_engine_loops_cut_total` | Loops that came back: their words were left out and their stretch listed in `review` of the result |

## The engine

```bash
curl -H "$AUTH" $TR/v1/operations/engine
```

The answer is explained in [Windows and capacity](page:concepts/windows-and-capacity#how-the-engine-plans-its-capacity). For operation, three fields matter most:

| Field | Watch for |
|---|---|
| `slots_free` | Always `0` together with a long queue: the engine is the limit |
| `slots` | Lower than expected after a change of model: the memory is the limit |
| `media_prepared` | Much higher than the requests in progress: audio waits for its time to live to be deleted |

A `503` with `engine_unavailable` means the API cannot reach the engine, or the engine is still loading its models.

## What happened to one request

```bash
curl -H "$AUTH" $TR/v1/transcriptions/5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11
```

`history` lists every status with its time and, when it matters, its reason; `stage` and `waiting_for` say what the request is doing or waiting for now; `failure` gives the reason, the side (`requester` or `service`) and the number of attempts. A credential with `transcriptions:read_all` reads the requests of every requester, also those that arrived as orders.

In the database, every call to the engine is kept in the table `operations.engine_call` with its kind (`prepare`, `transcribe`, `release`), its result or error and its duration, one row per call however many times it is tried (`call_key`, `attempts`): `started` right before the call is sent, which counts the attempt; `retrying` after a failed attempt while it may still work; `completed` once it worked; `failed` only when nothing will call it again (its request ended, or its job ran out of attempts). An answer that is not an attempt (an engine that is full, an engine that does not answer, a medium the engine had lost) puts the row back as it was: it only makes the job wait, and the worker logs it. A job that was not done because its request ended stays in `operations.process_queue` as `SKIPPED`, with `details.skippedReason`: `request_canceled`, `request_failed` (rejected or failed), `request_ended` or `window_gone`. The table `operations.audit_log` keeps who asked for or canceled each transcription through the API and every refused access, without content and without credentials.

## Logs

Every process writes its log to its standard output; collect it with the tools of your platform.

| Variable | Values | Default |
|---|---|---|
| `SERVICE_LOG_LEVEL` | `ERROR`, `WARN`, `INFO`, `DEBUG`, `VERBOSE`, `NONE` | `INFO` when `SERVICE_ENVIRONMENT` is `production`, `DEBUG` otherwise |

The engine prints its plan when it starts and one line per model loaded:

```text
[engine] 16 cores, 30.0 GiB: 4 slots x 4 threads, batches of 8
[engine] model cohere-transcribe-2.0-nano loaded
```

It does not log each request; its counters say what happened.

A process that starts with a wrong or missing variable stops at once and lists every problem it found.

## Retention

A worker deletes old records by itself. Every `RETENTION_INTERVAL_MS` (one hour by default) it queues one `RETENTION_CLEANUP` job per kind of record, and each job deletes in batches.

| Record | Kept for | Variable |
|---|---|---|
| Results | 168 hours after completion | `RESULT_RETENTION_HOURS` |
| Finished requests | 30 days | `RETENTION_REQUEST_DAYS` |
| Finished jobs | 7 days | `RETENTION_FINISHED_JOB_DAYS` |
| Failed jobs | 30 days | `RETENTION_FAILED_JOB_DAYS` |
| Log of calls to the engine | 30 days | `RETENTION_ENGINE_CALL_DAYS` |
| Audit log | 365 days | `RETENTION_AUDIT_DAYS` |
| Messages already sent or processed | 7 days | `RETENTION_MESSAGE_DAYS` |
| Messaging metrics | 30 days | `RETENTION_METRIC_DAYS` |
| Audio in the cache of the engine | 6 hours without use | `ENGINE_CACHE_TTL_SECONDS` |
| Tombstones of deleted requests | 365 days | `RETENTION_TOMBSTONE_DAYS` |

A finished request deleted after `RETENTION_REQUEST_DAYS` leaves a tombstone in `transcription.request_tombstone`: its `uuid`, owner, status and end time. While it is kept, an order `transcribe_media` repeated with that `request.uuid` creates nothing and the API answers `409 request_uuid_expired`.

At least one worker must run for retention to happen.

## Alerts

The service raises its alerts by itself, as the event `notification_generated`: when a background job ends as failed (`transcription_job_failed`), when the engine refuses the token of the service (`engine_unauthorized`) and when a job has found the engine not answering for longer than `ENGINE_UNAVAILABLE_GRACE_MS` (`engine_unavailable`). Each process raises the same engine alert at most once every ten minutes.

```json
{
  "notification": {
    "kind": "transcription_job_failed",
    "severity": "error",
    "details_version": 1,
    "details": { "job_type": "TRANSCRIPTION_WINDOW", "request_uuid": "5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11", "window": 3, "reason_code": "engine_unavailable", "attempts": 10 }
  }
}
```

Bind a queue to the routing key `transcription.notification_generated` and send what arrives to your alerting system. This needs `EVENTS_ENABLED=true` and the publisher.

Other conditions worth an alert, from the routes above:

| Condition | Source | Likely cause |
|---|---|---|
| `/health/ready` fails | Health | The database is down or unreachable |
| `/v1/operations/engine` answers `503` | Engine | The engine is down, loading, or unreachable |
| `oldest_pending_seconds` above what you accept | Queue | Not enough engine capacity, or no worker running |
| `failed` jobs above zero | Queue | See the `notification_generated` events |
| `engine_calls.failed` growing | Metrics | The engine fails or the media cannot be read |
| `messaging.dead_lettered` above zero | Metrics | Orders that could not be processed wait in `ORDER_DEAD_LETTER_QUEUE` (`<ORDER_QUEUE>.dead` by default) |
| `messaging.reconnections` growing | Metrics | The broker or the network to it is unstable |
| Requests with `waiting_for: operator` | API | The engine refuses the token of the service: check `ENGINE_TOKEN` or `ENGINE_TOKEN_FILE` on both sides |
| Events stop while requests complete | Bus | The publisher is down; events wait in the outbox and are sent when it returns |

## Backups

The state of the service is in PostgreSQL: requests, queue, results until they expire, outbox. Back up the database. The weights of the models can be downloaded again and the audio cache is temporary, so neither needs a backup.

More symptoms and their causes are in [Troubleshooting](page:guides/troubleshooting).
