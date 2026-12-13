---
title: Data
summary: The PostgreSQL schemas and tables of the service, what each one keeps, the relations between them and how long each record lives.
order: 20
---

# Data

The service keeps its data in one PostgreSQL database with three schemas. Only the table of applied migrations, `_prisma_migrations`, lives in `public`.

| Schema | Holds |
|---|---|
| `transcription` | The requests, their windows and their results |
| `operations` | The job queue, the log of calls to the engine, the audit log and the marks of deleted records |
| `resilientmq` | The inbox of orders, the outbox of events and the metrics of the messaging library |

## The `transcription` schema

![The tables of the transcription schema and their relations](./data-model.svg)

| Table | Keeps | Until |
|---|---|---|
| `request` | Each request: who asked (`owner`, `source`), its `reference`, the address of the medium, its options, its status and history, its languages, its progress and its failure | `RETENTION_REQUEST_DAYS` after it finished |
| `media_window` | Each window of a request being transcribed: its regions with their languages, and its words once done | The assembly, a failure or a cancellation |
| `transcript` | The result: segments, words when asked for, fingerprint, models and compute time | `RESULT_RETENTION_HOURS` after completion, or a cancellation |

Notes:

- The address of the medium (`media_url`) is forgotten once the request is closed. Only its host (`media_host`) stays.
- Windows and results go with their request: both reference it with `ON DELETE CASCADE`.
- The key of `media_window` is the request and the position of the window (`request_uuid`, `index`). A request has at most one `transcript`.
- `status` of a request is one of `QUEUED`, `PLANNING`, `TRANSCRIBING`, `ASSEMBLING`, `COMPLETED`, `FAILED` and `CANCELED`. The API shows them in lower case.
- `sha256` and `bytes` of a result are the fingerprint and the size of the canonical JSON of its segments. PostgreSQL reorders the keys of a `jsonb`, so the canonical form gives the same fingerprint to every reader.
- `RequestLedger` is the only code that changes the status of a request: each change is conditional on the status seen and writes the history in the same statement.

## The `operations` schema

| Table | Keeps | Until |
|---|---|---|
| `process_queue` | The jobs: plans, windows, assemblies, releases and retention, each with its status, its attempts, when it becomes available and which worker holds it | `RETENTION_FINISHED_JOB_DAYS` for finished jobs, `RETENTION_FAILED_JOB_DAYS` for failed ones |
| `webservice_log` | Every call to the engine: route, result and `durationMs` | `RETENTION_OUTBOUND_CALL_DAYS` |
| `audit_log` | Who asked for or canceled what, and every refusal. Never content, never a credential | `RETENTION_AUDIT_DAYS` |
| `deleted_record` | Marks of deleted records, so that a late message does not bring them back | Their own expiry |

The job types of `process_queue` are `TRANSCRIPTION_PLAN`, `TRANSCRIPTION_WINDOW`, `TRANSCRIPTION_ASSEMBLY`, `MEDIA_RELEASE` and `RETENTION_CLEANUP`.

## The `resilientmq` schema

The tables of the messaging library: `inbox_events` for the orders received, `outbox_events` for the events to publish and `metric_events` for its metrics. Messages are kept `RETENTION_MESSAGE_DAYS` and metrics `RETENTION_METRIC_DAYS`.

## Related documents

- [Architecture](./architecture.md) shows which process writes each table.