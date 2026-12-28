---
id: DES
status: draft
origin: code
sourceOfTruth: code
---

# Design

## Architecture

The service has two halves. The **control plane**, in TypeScript with NestJS and Fastify, receives the requests, keeps the queue of work in PostgreSQL and publishes the events. The **speech engine**, in Python, is the only part that touches audio and models. The two talk over HTTP through an internal interface, `engine/v1`, protected by a shared token.

The control plane is one image that runs as separate processes. Each one loads only the modules it uses and validates only the variables it reads:

| Process | Entry point | What it does |
| --- | --- | --- |
| `api` | `src/main.api.ts` | Serves the HTTP API: asks for, follows, reads and cancels transcriptions; operations routes. |
| `subscriber` | `src/main.subscriber.ts` | Consumes the orders of the bus and records them for the worker as `ORDER_INTAKE` jobs; on a signal it stops taking messages before it writes the orders in hand. |
| `worker` | `src/main.worker.ts` | Runs the jobs of the queue: orders, plans, windows, assemblies, releases and retention. |
| `publisher` | `src/main.publisher.ts` | Sends the events saved in the outbox to the bus. |
| `keys` | `src/main.keys.ts` | Creates keys, prints them and exits. |

Three traits shape the design. First, the work of a request is **split into jobs** kept in the database, so a crash repeats one window, the windows of a medium run in parallel on every free slot, and any worker can take any job. Second, **events are saved in the transaction of their change** (the outbox) and sent later, so an event never announces a change that was rolled back and a broken bus loses nothing. Third, **the engine admits work by slots and a memory budget** and answers `429` when full, so the control plane waits instead of the engine running out of memory.

The code is organised by feature under `src/modules`, and every `interface` and `type` lives in a declaration file `src/types/<feature>/<name>.types.d.ts` (tests: `tests/support/types/`); runtime values such as zod schemas and constants stay in their module, and the types refer to them with `import type`.

| Module | Responsibility |
| --- | --- |
| `auth`, `audit` | Service keys and tokens with scopes; who did what, and every refusal. |
| `requests` | Asking for, canceling and reading transcriptions, and applying the orders; `RequestLedger` moves a request between statuses; `FailureSides` tells a rejected request from a failed one. |
| `orders` | The subscriber of the orders and `OrderIntake`, which records them for the worker. |
| `planning`, `assembly` | Windows, segments, subtitle formats and parts of a result. |
| `engine` | `EngineClient`, the client of `engine/v1`; every call logged. |
| `transcription` | The runners of the jobs of a request; `MediaRequests` asks for the medium of an order and sweeps the questions not answered; `EngineOutcomes` decides whether a failed call means wait, retry or fail, and `EngineAlerts` raises the alerts of the engine. |
| `events` | Outbox, publisher, signatures and sealed fields. |
| `queue`, `worker` | The job queue in PostgreSQL and the worker that routes each type to its runner. |
| `operations` | Health, queue and metrics. |
| `contracts` | Serves the OpenAPI and AsyncAPI documents of the deployment. |
| `extensions` | API modules a deployment adds and names in `EXTENSION_MODULES`. The service ships none. |

The engine, in `engine/speech_engine`, has these parts:

| Part | What it does |
| --- | --- |
| `media` | Checks the address again and has ffmpeg read only the audio, as one channel at 16 kHz. |
| `vad`, `regions` | Find the regions of speech and the language of each, from its first `LANGUAGE_SAMPLE_SECONDS`. |
| `library`, `catalogue` | The models the engine knows and the ones picked by configuration. |
| `models` | One adapter per family of models (`cohere`, `whisper`, `onnx-asr`, `prompted`, and `fake` for tests); `weights` downloads weights at the exact revision of the catalogue. |
| `capacity`, `admission` | Plan slots, threads and batch size within `ENGINE_MEMORY_SHARE`, and refuse work when full. |
| `cache` | The audio of each prepared medium, deleted on release or after `ENGINE_CACHE_TTL_SECONDS`. |
| `engine`, `server` | Prepare a medium, transcribe a window, release; the routes of `engine/v1` and the counters of `/metrics`. |
| `loops` | Find the repetition loops of a model in the words of a piece (`ENGINE_LOOP_REPEATS`), where to split the piece to decode it again, and the words left once a loop is cut; `SpeechEngine._without_loops` uses them. |

## Design classes

![Design classes](./class-diagram.svg)

![Design classes: orders](./class-diagram-orders.svg)

![Design classes: operations and contracts](./class-diagram-operations.svg)

![Design classes: transcription](./class-diagram-transcription.svg)

![Design classes: worker](./class-diagram-worker.svg)

![Design classes: events](./class-diagram-events.svg)

![Design classes: speech engine](./class-diagram-engine.svg)

## Components

![Components](./components/components.svg)

## Deployment

![Deployment](./deployment/deployment.svg)

The same images run with Docker Compose (`etc/compose/docker-compose.yaml`) and with Kubernetes (`etc/kubernetes/base`). In Kubernetes each process has its deployment, the engine keeps its models in a volume claim, a job applies the migrations and a network policy keeps the engine reachable only from the control plane.

## Data model

![Data model](./data-model/data-model.svg)

![Data model: supporting tables](./data-model/data-model-supporting.svg)

| Schema | Table | Keeps | Until |
| --- | --- | --- | --- |
| `transcription` | `request` | Each request: who asked, its `reference`, the address, the options, the status, its stage and what it waits for, the history, the languages, the progress and the failure. | `RETENTION_REQUEST_DAYS` after it finished |
| `transcription` | `media_window` | Each window of a request being transcribed: its regions and, once done, its words, the model of each language and `review`, the stretches the engine left out. | The assembly, a failure or a cancellation |
| `transcription` | `transcript` | The result: segments, words when asked for, fingerprint, `review` (the stretches left out, `[]` when none), models and compute time. | `RESULT_RETENTION_HOURS` after completion |
| `transcription` | `request_tombstone` | What is left of a request past its retention: `uuid`, owner, status and end time, to refuse its `request.uuid` again. | `RETENTION_TOMBSTONE_DAYS` |
| `operations` | `process_queue` | The jobs with their status, attempts, availability and lease. | `RETENTION_FINISHED_JOB_DAYS` or `RETENTION_FAILED_JOB_DAYS` |
| `operations` | `engine_call` | Every call to the engine, one row however many times it is tried: status (`started`, `retrying`, `completed`, `failed`), attempts, route, result and `durationMs`. | `RETENTION_ENGINE_CALL_DAYS` |
| `operations` | `audit_log` | Who asked for or canceled what, and every refusal. Never content, never a credential. | `RETENTION_AUDIT_DAYS` |
| `resilientmq` | `inbox_events`, `outbox_events`, `metric_events` | Orders received, events to publish and metrics of the messaging library. | `RETENTION_MESSAGE_DAYS`, `RETENTION_METRIC_DAYS` |

Only the table of applied migrations, `_prisma_migrations`, lives in `public`. Windows and results reference their request with `ON DELETE CASCADE`. The fingerprint of a result is computed on the canonical JSON of its segments, because PostgreSQL reorders the keys of a `jsonb`. The `review` columns of `media_window` and `transcript` (`jsonb`, `NOT NULL`, default `[]`) were added by the migration `20261216233000_transcript_review`, which only adds columns.

## Use-case realizations

| ID | Use case | Sequence |
| --- | --- | --- |
| UC-001 | [Ask for a transcription](./use-cases/requestTranscription/README.md) | [sequence](./use-cases/requestTranscription/sequence.svg), [storing](./use-cases/requestTranscription/sequence-store.svg) |
| UC-002 | [Order a transcription on the bus](./use-cases/orderTranscription/README.md) | [sequence](./use-cases/orderTranscription/sequence.svg), [applying](./use-cases/orderTranscription/sequence-apply.svg), [medium](./use-cases/orderTranscription/sequence-media.svg), [events](./use-cases/orderTranscription/sequence-events.svg) |
| UC-003 | [Transcribe a medium](./use-cases/transcribeMedium/README.md) | [sequence](./use-cases/transcribeMedium/sequence.svg), [windows](./use-cases/transcribeMedium/sequence-windows.svg), [assembly](./use-cases/transcribeMedium/sequence-assembly.svg) |
| UC-004 | [Follow transcriptions](./use-cases/followTranscription/README.md) | [sequence](./use-cases/followTranscription/sequence.svg) |
| UC-005 | [Read a result](./use-cases/readResult/README.md) | [sequence](./use-cases/readResult/sequence.svg) |
| UC-006 | [Cancel a transcription](./use-cases/cancelTranscription/README.md) | [sequence](./use-cases/cancelTranscription/sequence.svg) |
| UC-007 | [List the languages](./use-cases/listLanguages/README.md) | [sequence](./use-cases/listLanguages/sequence.svg) |
| UC-008 | [Operate the service](./use-cases/operateService/README.md) | [sequence](./use-cases/operateService/sequence.svg), [background](./use-cases/operateService/sequence-background.svg) |
| UC-009 | [Create keys](./use-cases/createKeys/README.md) | [sequence](./use-cases/createKeys/sequence.svg) |
| UC-010 | [Read the contracts](./use-cases/readContracts/README.md) | [sequence](./use-cases/readContracts/sequence.svg) |
