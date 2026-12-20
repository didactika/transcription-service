---
title: Windows and capacity
summary: How a medium is cut into windows, how the engine decides how much work it takes at once, what happens when it is full and how to match the workers to it.
order: 30
---

Two things decide how fast the service works: how the work is cut, and how much of it the engine runs at the same time. This page explains both and the settings that control them.

## Windows

A *window* is a piece of the speech of one medium that is transcribed as one job. The plan cuts the regions of speech into windows of about `WINDOW_SECONDS` (600 seconds, ten minutes, by default).

| Property | Why it matters |
|---|---|
| A window is closed between two regions, never inside one | No word is cut in half |
| Every window is independent | Windows run in any order, on any worker, several at once |
| Every window is saved on its own | A crash repeats only the windows that were running |
| A window lists its regions with their languages | The engine needs nothing else to transcribe it |

A shorter window gives more, smaller jobs: less work is repeated after a crash, at the price of more calls to the engine. A longer window does the opposite. `WINDOW_SECONDS` accepts values from 30 to 3600.

The progress of a request is counted in windows: `windows.done` of `windows.total`.

## Slots

The engine does not take every call it receives. It has a fixed number of *slots*; a slot is the right to transcribe one window. A call that finds a free slot takes it and gives it back when it ends.

Preparing a medium runs apart from the slots, so a slow download never keeps a slot from transcribing. It has two kinds of lane of its own: `ENGINE_DOWNLOADS` (as many as slots) media read into audio at once, which takes little memory, and `ENGINE_PREPARE_SLOTS` (1) media analysed at once for their speech and languages, which takes the memory the model that identifies languages needs (`analysis_memory_mb` of the catalogue, 768 MB for the default model), whatever the length of the medium: the voice detector reads the audio in chunks of five minutes. A medium already downloaded waits for its analysis instead of being refused, so the next medium is downloading while another is analysed and the slots transcribe. Each lane has threads of its own, which the plan counts against the cores: see how the engine plans its capacity, below.

A download is bounded by the length of the medium (see the limits below), and the engine stops working on a medium as soon as the worker that called hangs up, for instance when its call passed `ENGINE_CALL_DEADLINE_MS`: ffprobe and ffmpeg are stopped, the partial audio is deleted and both lanes are freed. Such work is counted in `speech_engine_abandoned_total`, not as a failure.

The number of slots is the main limit of the service, because each piece of work needs processor cores and memory:

- each slot uses a number of *threads*, the processor cores one transcription works with at the same time;
- each slot needs memory of its own while it transcribes, on top of the memory the weights of the models take once.

## Batches

Inside a window, the engine does not give the regions to the model one by one. It groups them in *batches*: several regions that go through the model together, which is faster than one at a time.

Before making the batches, the engine sorts the regions of each language by length. A batch is as slow as its longest region, because the shorter ones are filled with silence up to that length; putting regions of similar length together avoids that waste. In the [study on batching](page:studies/batching-and-parallelism), sorting raised the speed of the same model on the same recordings from 22.3 to 31.8 hours of audio per hour, with no change in the text.

The Whisper models work another way. Whisper always hears clips of 30 seconds and fills a shorter one with silence, so a region of 10 seconds costs as much as a full clip. The engine therefore gives Whisper every region of a language at once, in the order of the recording; Whisper joins neighbouring regions into clips of up to 30 seconds and decodes several clips together. Inside this engine that made Whisper large-v3 turbo three and a half times faster, as measured in [Check inside the engine](page:studies/engine-validation).

## How the engine plans its capacity

When it starts, the engine measures the processor cores and the memory its container may use, and plans from them. Every thread it will run is counted against the cores, so that the container never has more threads ready to run than cores to run them on.

### Where the threads go

A medium goes through three lanes of the engine, one after the other, and each lane has threads of its own:

| Lane | How many at once | Threads of each | What runs there |
|---|---|---|---|
| Download | `ENGINE_DOWNLOADS`, as many as slots by default | 1 | ffprobe and ffmpeg read the audio of the medium; both run with `-threads 1`, which is all that reading audio needs |
| Analysis | `ENGINE_PREPARE_SLOTS` (1) | `ENGINE_ANALYSIS_THREADS` (2) | The voice detector finds the speech on one thread, then the model that identifies languages hears each region with the threads of the lane |
| Slot | The slots | The threads per slot | The model transcribes a window |

The plan keeps the sum within the cores, unless the threads per slot are fixed by hand:

```text
slots × threads per slot + analysis lanes × analysis threads + downloads ≤ cores
```

Every runtime gets exactly the threads the plan gives it: PyTorch (Cohere Transcribe, Rumble) sets them call by call, so the same model transcribes with the threads of a slot and identifies languages with those of an analysis lane; CTranslate2 (Whisper) keeps one team of threads for each call that may run at once, one per slot, and one per analysis lane for the model that identifies languages; ONNX Runtime (Parakeet, Canary) shares one team of the threads of a slot between the slots, and the voice detector runs on one thread. Libraries the plan gives no threads to (the arithmetic of NumPy, the tokenizers) run on one thread.

When the model that identifies languages is a Whisper model that also transcribes (`ENGINE_LANGUAGE_MODEL` equal to `ENGINE_MODEL`, or to a model of `ENGINE_LANGUAGE_ROUTES`), CTranslate2 cannot change its threads from one call to the next: the analysis lane then runs it with the threads of a slot, and the plan counts it so.

### The steps of the plan

| Value | How it is planned |
|---|---|
| Memory budget | Memory of the container × `ENGINE_MEMORY_SHARE` (0.9 by default) |
| Analysis threads | `ENGINE_ANALYSIS_THREADS` (2), the analysis lanes together at most a quarter of the cores, at least 1 thread each: 1 in a container of fewer than 8 cores |
| Threads to plan the slots with | 4, or the number of cores when there are fewer |
| Slots by cores | (Cores − analysis lanes × analysis threads) divided by the threads to plan with plus 1, the core of the download each slot brings |
| Slots by memory | (Budget − memory of the weights of every model picked − the memory of each analysis lane − 64 MB per download) divided by the memory one transcription needs at its peak |
| Slots | The smaller of the two, and at least 1 |
| Downloads | As many as slots |
| Threads per slot | (Cores − analysis lanes × analysis threads − downloads) divided by the slots, at most 8: the slots get the cores the other lanes leave |
| Batch size | Twice the threads to plan with, at most 16; 8 with 4 threads. It does not grow with the threads the slots get afterwards, so that more threads never take more memory |

At most 8 threads per slot because one transcription is no faster with more: in the [study on batching and parallelism](page:studies/batching-and-parallelism), Cohere Transcribe ran at 31.8 hours of audio per hour with 8 threads and at 20.5 with 12.

The memory figures of each model come from the catalogue: see [Models reference](page:reference/models).

### Worked example: the production container

The default model (`cohere-transcribe-2.0-nano`: 2048 MB of weights, 1280 MB per transcription, 768 MB per analysis lane; it also identifies the languages) in a container limited to 20 cores and 6 GiB:

```text
budget             = 6 GiB × 0.9                                   = 5529 MB
threads to plan    = 4
analysis           = 1 lane × 2 threads                            = 2 threads
slots by cores     = (20 − 2) / (4 + 1)                            = 3
slots by memory    = (5529 − 2048 − 768) / (1280 + 64)            = 2
slots              = the smaller of 3 and 2                        = 2
downloads          = as many as slots                              = 2
threads per slot   = (20 − 2 − 2) / 2                              = 8
batch size         = 4 × 2                                         = 8
threads            = 2 × 8 + 1 × 2 + 2 × 1                         = 20 of 20 cores
```

Memory decides the slots here: a third slot would not fit in the 6 GiB. The cores it leaves go to the two slots, 8 threads each, the point where one transcription is fastest. The first line of the log of the engine says the same:

```text
[engine] 20 cores, 6.0 GiB: 2 slots x 8 threads, batches of 8; 1 preparing x 2 threads, 2 downloads x 1 thread; 20 threads for 20 cores; 5504 MiB planned of a budget of 5529 MiB
```

Before the plan counted every thread, the downloads and the analysis lane were left out of it, and ffmpeg and the libraries without threads of their own took one thread per core of the host, which may have more cores than the container.

### Worked example: a larger container

The same model in a container with 16 cores and 30 GiB:

```text
budget           = 30 GiB × 0.9                           = 27648 MB
slots by cores   = (16 − 2) / (4 + 1)                     = 2
slots by memory  = (27648 − 2048 − 768) / (1280 + 64)    = 18
slots            = the smaller of 2 and 18                = 2
threads per slot = (16 − 2 − 2) / 2                       = 6
threads          = 2 × 6 + 2 + 2                          = 16 of 16 cores
```

`GET /v1/operations/engine` shows the plan in use, with `thread_budget`, the threads of every lane and their total against the cores:

```json
{
  "device": "cpu",
  "cores": 20,
  "slots": 2,
  "slots_free": 1,
  "prepare_slots": 1,
  "prepare_slots_free": 1,
  "downloads": 2,
  "downloads_free": 1,
  "threads_per_slot": 8,
  "analysis_threads": 2,
  "thread_budget": { "slots": 16, "analysis": 2, "downloads": 2, "total": 20, "cores": 20 },
  "batch_size": 8,
  "memory_budget_bytes": 5153960755,
  "media_prepared": 2,
  "model": "cohere-transcribe-2.0-nano",
  "language_model": "cohere-transcribe-2.0-nano",
  "language_routes": { "ru": "whisper-large-v3-turbo" },
  "models": [
    { "name": "cohere-transcribe-2.0-nano", "languages": ["ar", "de", "el", "en", "es", "fr", "it", "ja", "ko", "nl", "pl", "pt", "vi", "zh"] },
    { "name": "whisper-large-v3-turbo", "languages": ["ru"] }
  ]
}
```

### Setting the plan by hand

These variables of the engine replace the planned values. `0`, the default of the first four, means "plan it".

| Variable | Replaces |
|---|---|
| `ENGINE_SLOTS` | The number of slots |
| `ENGINE_THREADS_PER_SLOT` | The threads of each slot, cut to the cores the analysis lanes leave when they do not fit |
| `ENGINE_BATCH_SIZE` | The regions per batch |
| `ENGINE_DOWNLOADS` | The downloads at once |
| `ENGINE_ANALYSIS_THREADS` | The threads of each analysis lane (2) |

A value set by hand is used as it is: the engine does not check that it fits in the memory. Threads per slot are the exception: when the slots and the analysis lanes leave fewer cores than `ENGINE_THREADS_PER_SLOT` asks for, the engine cuts them and says so in its log. The downloads do not count there: they mostly wait for the network, and share the cores of the slots. When the slots and the analysis lanes need more threads than cores even with one thread per slot, the log says that too. [Deployment and sizing](page:guides/deployment-and-sizing) explains when to set them and gives the values the study measured.

## When the engine is full

A call that finds no free slot is not queued inside the engine. The engine answers at once with `429` and the header `Retry-After`, which says in how many seconds to try again (2 seconds).

The worker then puts the job back in the queue for that time plus a random extra of up to half of it, so that waiting jobs do not all come back at the same instant. This wait does not count as an attempt: a job can wait for a free slot as often as needed, and only a job still waiting after the six hours the worker allows any wait fails its request with `engine_unavailable`. Meanwhile the request says `waiting_for: engine_busy`.

Because the engine refuses instead of queuing, its memory use has a ceiling. This is what keeps it from running out of memory when many requests arrive together.

> [!NOTE]
> This `429` travels between the worker and the engine, inside the service. A requester never sees it. The `429` a requester may see is `rate_limited`, the limit of requests per minute of the API.

## Workers and slots

The worker reads the slots of the engine from `/engine/v1/capacity` when it starts and every `ENGINE_CAPACITY_REFRESH_MS` (one minute), and sends the engine at most that many calls at once. It takes as many windows at once as the engine has slots, or `WORKER_CONCURRENCY` when that is set and smaller, and up to `WORKER_PLAN_CONCURRENCY` plans, never more than the downloads of the engine. A plan or a window that finds its lane taken waits inside the worker for it to free up, without calling the engine.

The worker also keeps the engine fed without running ahead of it. It keeps a *prepared reserve*: as many requests as the engine has slots (`WORKER_PREPARED_RESERVE`, `0` by default, which follows the slots as they change) asked for their medium, being prepared, or prepared and waiting for a slot. A slot that frees then always finds a medium ready, and no more media are prepared, nor read grants opened, than that. A queued request starts down the pipeline only while the reserve has room (requests in `awaiting_media`, `preparing` and `prepared`, plus the plans already claimed and not started yet) and while fewer requests are in the pipeline than `WORKER_PIPELINE_REQUESTS` (by default the slots plus the reserve: those in the reserve and those in `transcribing`). The cap applies to every queued request, asked through the API or by an order, with its medium or without it; requests asked through the API still come first, and one request is let in each time a plan is claimed. A request whose medium was given is already in and is never held back. While it waits for its turn a request says `waiting_for: pipeline`. So the next media are asked for and prepared while the slots transcribe, and no more addresses are asked for, nor more audio prepared, than can be used before their grants run out.

So nothing has to be matched by hand: give the engine more cores and memory, and the worker follows on its next reading. The engine works out its slots from the cores and the memory of its container (see [Deployment and sizing](../guides/deployment-and-sizing.md)).

When several workers share one engine, each sends up to all the slots, and the engine refuses what does not fit. Such an answer is not a failure: the job waits without spending an attempt, the row of the call in `engine_call` is put back as it was before the call, and the worker logs how many there were once a minute.

### How the slots are shared between requests

The windows of one request do not take every slot while the others wait. With S slots and N requests that have windows running or due, each request runs at most S / N windows at once, rounded down, and the first S mod N requests in the order of the queue (the API before the bus, then by priority, then by age) one more. A request alone takes every slot; as many requests as slots, or more, run one window each, the first in that order, and the next one starts as soon as one of them has no window left. Since the order of the queue decides who gets the extra slots, an urgent request finishes sooner. The share is decided inside the claim, so it holds however many workers run. `WORKER_WINDOWS_PER_REQUEST` replaces the fair share by a fixed most windows per request.

On 4 slots, by default:

| Videos with windows | Windows of each at once | Prepared reserve | Requests in the pipeline at most |
|---|---|---|---|
| 1 | 4 | 4 | 8 |
| 2 | 2 and 2 | 4 | 8 |
| 3 | 2, 1 and 1 (the 2 to the first by priority) | 4 | 8 |
| 4 | 1 each | 4 | 8 |
| 10 | 1 each for the first 4 by priority; the other 6 wait for a slot, in that order | 4 | 8 |

With 10 videos queued, 4 are transcribed and 4 more are asked for their medium, prepared or ready; the other 2 stay `queued` with `waiting_for: pipeline`. `GET /v1/operations/engine` shows the limits in use and the requests at each step, in `scheduling`.

## Limits of one medium

| Variable of the engine | Default | Limit |
|---|---|---|
| `MAX_MEDIA_SECONDS` | `43200` (12 hours) | Longest medium; a longer one is rejected with `media_too_long` |
| `MEDIA_TIMEOUT_SECONDS` | `3600` (1 hour) | Longest time to read the audio of one medium |
| `MEDIA_TIMEOUT_PER_SECOND` | `0.25` | Seconds a download may take per second of media, once ffprobe knows its length; the download is stopped at `MEDIA_TIMEOUT_PER_SECOND` × length + `MEDIA_TIMEOUT_MARGIN_SECONDS`, never later than `MEDIA_TIMEOUT_SECONDS` |
| `MEDIA_TIMEOUT_MARGIN_SECONDS` | `120` | Seconds added to the proportional download time; when the length of the media is unknown, only `MEDIA_TIMEOUT_SECONDS` applies |
| `ENGINE_CACHE_TTL_SECONDS` | `21600` (6 hours) | Audio not used for this long is deleted from the cache |

The audio kept in the cache takes about 115 MB per hour of medium. The cache must be large enough for the media being worked on at the same time.
