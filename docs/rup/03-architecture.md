# Architecture

## Processes

One image, four processes, plus the engine and the migration image. Each process loads
only the modules it uses and validates only the variables it reads.

```plantuml
@startuml
skinparam componentStyle rectangle
actor Requester
cloud "Media host" as media
queue "RabbitMQ" as broker
database "PostgreSQL\ntranscription · operations · resilientmq" as db

node "api" as apiNode {
  [HTTP API v1] as api
}
node "subscriber" as subscriberNode {
  [Order consumer] as subscriber
}
node "worker" as workerNode {
  [Plan, windows, assembly] as worker
}
node "publisher" as publisherNode {
  [Outbox relay] as publisher
}
node "engine (no public port)" as engineNode {
  [Speech engine] as engine
}

Requester --> api : HTTPS, key or JWT
broker --> subscriber : orders
api --> db
subscriber --> db : requests, through the inbox
worker --> db
worker --> engine : engine/v1, token
api --> engine : capacity, languages
engine --> media : audio only, checked address
publisher --> db : claim outbox rows
publisher --> broker : events
@enduml
```

## Modules

| Module | Responsibility |
|---|---|
| `auth`, `audit` | Service keys and JWTs with scopes; who did what, and every refusal |
| `requests` | Asking for, canceling and reading transcriptions, whichever way they arrive; `RequestLedger` is the only place that moves a request between statuses, with its history and its events |
| `orders` | The subscriber: validates the orders and hands them to `requests` |
| `planning` | `WindowPlanner` cuts the regions of speech into windows |
| `assembly` | `SegmentBuilder` forms the segments, `SubtitleFormats` writes WebVTT, SubRip and text, `TranscriptParts` fingerprints and cuts results into parts |
| `engine` | `EngineClient`, the client of `engine/v1`: every call logged, every error classified |
| `transcription` | The runners of `TRANSCRIPTION_PLAN`, `TRANSCRIPTION_WINDOW`, `TRANSCRIPTION_ASSEMBLY` and `MEDIA_RELEASE`; `EngineOutcomes` decides wait, retry or fail |
| `events` | `EventOutbox` writes events in the transaction of the change; the publisher sends them |
| `queue`, `worker` | The PostgreSQL job queue and the worker that routes each job type to its runner |
| `operations` | Health, queue, metrics |

## The life of a request

```plantuml
@startuml
hide empty description
[*] --> queued : accepted
queued --> planning : a worker takes the plan
planning --> transcribing : windows queued
planning --> failed : medium unreadable,\nno language with a model
transcribing --> assembling : last window done
transcribing --> failed : attempts run out
assembling --> completed : transcription_completed
queued --> canceled
planning --> canceled
transcribing --> canceled
completed --> canceled : result erased
completed --> [*]
failed --> [*]
canceled --> [*]
@enduml
```

```plantuml
@startuml
participant "worker" as W
participant "engine" as E
database "PostgreSQL" as D

W -> D : claim TRANSCRIPTION_PLAN
W -> E : POST /engine/v1/media {url, languages}
E --> W : media_id, regions with languages, languages
W -> D : request transcribing, windows, one job per window,\nlanguage_detected (one transaction)
par windows in any order, on any worker
  W -> D : claim TRANSCRIPTION_WINDOW n
  W -> E : POST /engine/v1/media/{id}/windows {regions}
  alt engine full
    E --> W : 429 Retry-After
    W -> D : wait, no attempt spent
  else medium lost
    E --> W : 404 media_not_found
    W -> E : prepare again, then transcribe
  end
  E --> W : words, model of each language
  W -> D : window done, windows_done + 1;\nthe last one queues the assembly
end
W -> D : claim TRANSCRIPTION_ASSEMBLY
W -> D : transcript, request completed, MEDIA_RELEASE,\ntranscription_completed in parts (one transaction)
W -> E : DELETE /engine/v1/media/{id}
@enduml
```

## The engine

The engine (`engine/`, Python) is the only part that touches audio and models.

| Part | What it does |
|---|---|
| `media` | Checks the address again (HTTPS, allow list, every resolved address public, every redirection), and has ffmpeg read only the audio as 16 kHz mono PCM, with a closed list of protocols and limits of size and time |
| `regions` | Finds the regions of speech (Silero VAD, or by energy) and identifies the language of each, smoothing short stretches into the language around them |
| `models` | The catalogue: one model per set of languages, loaded at start-up at an exact revision |
| `capacity`, `admission` | Measures the cores and memory of its container, plans slots, threads and batch size within `ENGINE_MEMORY_SHARE`, and answers `429` when every slot is busy |
| `cache` | The audio of each prepared medium, memory-mapped, deleted on release or after its time |
| `server` | `engine/v1`: health, capacity, prepare, transcribe, release, metrics; a token on every route but health |

## Robustness

| Failure | What happens |
|---|---|
| Worker dies | Its jobs stay reserved until their lease expires (five minutes) and another worker takes them; only those jobs repeat |
| Engine dies or restarts | Calls fail and are retried; a window whose medium the engine lost prepares it again |
| Engine full | `429`: the job waits for the time the engine asked, without spending an attempt |
| Broker down | Events stay in the outbox until the publisher can send them; orders wait in the broker |
| Repeated order | The inbox and `request.uuid` make it do nothing twice |
| Cancellation while working | Every runner checks the status in the same statement that changes it; late jobs are skipped |
