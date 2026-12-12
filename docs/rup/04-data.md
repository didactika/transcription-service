# Data

One PostgreSQL database, three schemas. Only `_prisma_migrations` lives in `public`.

## `transcription`

```plantuml
@startuml
hide circle
entity request {
  * uuid : uuid
  --
  reference : varchar(200)
  priority : high | normal | low
  source : api | order
  owner : varchar(255)
  media_url : text
  media_host : varchar(255)
  options : jsonb
  status : RequestStatus
  history : jsonb
  language, languages
  media_id, duration_ms, speech_ms
  windows_total, windows_done
  failure : jsonb
  started_at, finished_at, created_at, updated_at
}
entity media_window {
  * request_uuid : uuid
  * index : int
  --
  start_ms, end_ms : int
  regions : jsonb
  status : PENDING | DONE
  words, models : jsonb
  compute_ms, done_at
}
entity transcript {
  * request_uuid : uuid
  --
  language, languages
  duration_ms
  segments, words : jsonb
  segment_count, sha256, bytes
  models : jsonb
  compute_ms
  created_at, expires_at
}
request ||--o{ media_window
request ||--o| transcript
@enduml
```

| Table | Keeps | Until |
|---|---|---|
| `request` | Each request: who asked (`owner`, `source`), its `reference`, the address of the medium (forgotten once the request is closed, only its host stays), options, status and history, languages, progress, failure | `RETENTION_REQUEST_DAYS` after it finished |
| `media_window` | Each window of a request being transcribed: its regions with their languages, and its words once done | The assembly, a failure or a cancellation |
| `transcript` | The result: segments, words when asked for, fingerprint, models, compute time | `RESULT_RETENTION_HOURS` after completion, or a cancellation |

Windows and results go with their request (`ON DELETE CASCADE`).

## `operations`

| Table | Keeps | Until |
|---|---|---|
| `process_queue` | Jobs: plans, windows, assemblies, releases, retention | `RETENTION_FINISHED_JOB_DAYS`, `RETENTION_FAILED_JOB_DAYS` |
| `webservice_log` | Every call to the engine: route, result, `durationMs` | `RETENTION_OUTBOUND_CALL_DAYS` |
| `audit_log` | Who asked for or canceled what, and every refusal | `RETENTION_AUDIT_DAYS` |
| `deleted_record` | Marks of deleted records | Their own expiry |

## `resilientmq`

The inbox of orders, the outbox of events and the metrics of the messaging library, kept
`RETENTION_MESSAGE_DAYS` and `RETENTION_METRIC_DAYS`.
