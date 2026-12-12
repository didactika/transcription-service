---
title: Architecture
summary: The processes of the service and how they talk, the modules of the control plane, the parts of the speech engine, the life of a request and what happens when a part fails.
order: 10
---

# Architecture

The service has two halves. The *control plane*, written in TypeScript, receives the requests, keeps the queue of work and publishes the events. The *speech engine*, written in Python, is the only part that touches audio and models. The two talk over HTTP, through an internal API called `engine/v1`.

## Processes

The control plane is one image that runs as four processes. Each process loads only the modules it uses and validates only the variables it reads. The engine has its own image, and a migration image prepares the database.

![The processes of the service and what each one talks to](./architecture-processes.svg)

| Process | What it does | Talks to |
|---|---|---|
| `api` | Serves the HTTP API: asks for, follows, reads and cancels transcriptions; operations routes | The database; the engine, for its capacity and its languages |
| `subscriber` | Consumes the orders from the message bus and turns them into requests | The message bus; the database |
| `worker` | Takes jobs from the queue: plans, windows, assemblies, releases and retention | The database; the engine |
| `publisher` | Sends the events saved in the outbox to the message bus | The database; the message bus |
| `engine` | Reads the audio, finds the speech and its languages, transcribes | The host of the medium, for the audio only |

The same image also holds `keys`, a command that creates service keys and exits.

Two terms of the table:

- The *outbox* is a table where an event is saved in the same transaction as the change it announces. The publisher sends it afterwards, so an event exists if and only if its change was saved.
- The *inbox* is a table where each order is recorded when it arrives, so that an order delivered twice is handled once.

## Modules of the control plane

The code is organised by feature, under `src/modules`.

| Module | Responsibility |
|---|---|
| `auth`, `audit` | Service keys and JWTs with scopes; who did what, and every refusal |
| `requests` | Asking for, canceling and reading transcriptions, whichever way they arrive. `RequestLedger` is the only place that moves a request between statuses, with its history and its events |
| `orders` | The subscriber: validates the orders and hands them to `requests` |
| `planning` | `WindowPlanner` cuts the regions of speech into windows |
| `assembly` | `SegmentBuilder` forms the segments, `SubtitleFormats` writes WebVTT, SubRip and text, `TranscriptParts` computes the fingerprint and cuts results into parts |
| `engine` | `EngineClient`, the client of `engine/v1`: every call logged, every error classified |
| `transcription` | The runners of the jobs `TRANSCRIPTION_PLAN`, `TRANSCRIPTION_WINDOW`, `TRANSCRIPTION_ASSEMBLY` and `MEDIA_RELEASE`. `EngineOutcomes` decides whether a failed call means wait, retry or fail |
| `events` | `EventOutbox` writes events in the transaction of the change; the publisher sends them |
| `queue`, `worker` | The job queue kept in PostgreSQL, and the worker that routes each job type to its runner. The worker also runs the retention job |
| `operations` | Health, queue and metrics |
| `extensions` | The extension point: API modules that a deployment adds in its own folder and names in `EXTENSION_MODULES`. The service ships none |

Every `interface` and `type` lives in `src/types/<feature>/`, never inside the classes that use it.

## The life of a request

A request goes through these statuses. `completed`, `failed` and `canceled` are final, except that a completed request can still be canceled, which erases its result.

![The statuses of a request and the changes between them](./architecture-request-states.svg)

The work of one request is split into jobs, so that a failure repeats one job and not the whole medium.

![The calls between the worker, the engine and the database for one request](./architecture-request-sequence.svg)

| Step | Job | What happens |
|---|---|---|
| Plan | `TRANSCRIPTION_PLAN` | The engine reads the audio and returns the regions of speech with their languages. The worker cuts them into windows and queues one job per window, in one transaction |
| Windows | `TRANSCRIPTION_WINDOW` | Each window is transcribed on its own, in any order and on any worker. The last one queues the assembly |
| Assembly | `TRANSCRIPTION_ASSEMBLY` | The words of all the windows become segments. The result, the completed status, the release job and the `transcription_completed` event are saved in one transaction |
| Release | `MEDIA_RELEASE` | The engine deletes its copy of the audio |

## The engine

The engine lives in `engine/`, in the package `speech_engine`.

| Part | What it does |
|---|---|
| `media` | Checks the address again (HTTPS, allow list, every resolved address public, every redirection) and has ffmpeg read only the audio, as one channel at 16 kHz, with a closed list of protocols and limits of length and time |
| `vad`, `regions` | Find the regions of speech, with Silero VAD or by loudness, and tell the language of each from its first `LANGUAGE_SAMPLE_SECONDS`, giving short regions the language around them |
| `library`, `catalogue` | The models the engine knows and the ones picked: the main model (`ENGINE_MODEL`), the language model (`ENGINE_LANGUAGE_MODEL`) and a model for some languages (`ENGINE_LANGUAGE_ROUTES`). `MODELS_FILE` replaces the built-in list |
| `models` | One adapter per family of models: `cohere`, `whisper`, `onnx-asr` and `prompted`, plus `fake` for tests. `weights` downloads the weights at the exact revision of the catalogue |
| `capacity`, `admission` | Measure the cores and the memory of the container, plan slots, threads and batch size within `ENGINE_MEMORY_SHARE`, and answer `429` when every slot is busy |
| `cache` | The audio of each prepared medium, memory-mapped, deleted on release or after its time |
| `engine` | Prepares a medium and transcribes a window: groups the regions by language, sorts them by length, and gives them to the model in batches |
| `server` | `engine/v1`: health, capacity, prepare, transcribe, release and metrics. A token on every route but health |

The main model and the language model are loaded when the engine starts, and it is not ready until they are in memory. A model named only in a route is loaded the first time a region in its language arrives.

The language model is the main model when that is Cohere Transcribe. Next to any other main model the engine loads Whisper tiny for the job, unless `ENGINE_LANGUAGE_MODEL` names another.

## Robustness

| Failure | What happens |
|---|---|
| The worker dies | Its jobs stay reserved until their lease expires, five minutes, and another worker takes them. Only those jobs repeat |
| The engine dies or restarts | Calls fail and are retried. A window whose medium the engine lost prepares it again |
| The engine is full | `429`: the job waits for the time the engine asked, without spending an attempt |
| The message bus is down | Events stay in the outbox until the publisher can send them. Orders wait in the bus |
| An order is repeated | The inbox and `request.uuid` make it do nothing twice |
| A cancellation arrives while working | Every runner checks the status in the same statement that changes it. Late jobs are skipped |

A *lease* is the time for which a job belongs to the worker that took it. The worker extends it while it works.

## Related documents

- [Data](./data.md) describes the tables these processes read and write.
- [Decisions](./decisions.md) gives the reason for each choice shown here.
- [Use cases](../requirements/use-cases.md) lists what the processes must achieve.
