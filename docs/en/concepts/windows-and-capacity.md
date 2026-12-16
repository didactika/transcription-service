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

Preparing a medium runs apart from the slots, so a slow download never keeps a slot from transcribing. It has two kinds of lane of its own: `ENGINE_DOWNLOADS` (as many as slots) media read into audio at once, which takes little memory, and `ENGINE_PREPARE_SLOTS` (1) media analysed at once for their speech and languages, which takes the memory of a slot. A medium already downloaded waits for its analysis instead of being refused, so the next medium is downloading while another is analysed and the slots transcribe.

A download is bounded by the length of the medium (see the limits below), and the engine stops working on a medium as soon as the worker that called hangs up, for instance when its call passed `ENGINE_CALL_DEADLINE_MS`: ffprobe and ffmpeg are stopped, the partial audio is deleted and both lanes are freed. Such work is counted in `speech_engine_abandoned_total`, not as a failure.

The number of slots is the main limit of the service, because each piece of work needs processor cores and memory:

- each slot uses a number of *threads*, the processor cores one transcription works with at the same time;
- each slot needs memory of its own while it transcribes, on top of the memory the weights of the models take once.

## Batches

Inside a window, the engine does not give the regions to the model one by one. It groups them in *batches*: several regions that go through the model together, which is faster than one at a time.

Before making the batches, the engine sorts the regions of each language by length. A batch is as slow as its longest region, because the shorter ones are filled with silence up to that length; putting regions of similar length together avoids that waste. In the [study on batching](page:studies/batching-and-parallelism), sorting raised the speed of the same model on the same recordings from 22.3 to 31.8 hours of audio per hour, with no change in the text.

The Whisper models work another way. Whisper always hears clips of 30 seconds and fills a shorter one with silence, so a region of 10 seconds costs as much as a full clip. The engine therefore gives Whisper every region of a language at once, in the order of the recording; Whisper joins neighbouring regions into clips of up to 30 seconds and decodes several clips together. Inside this engine that made Whisper large-v3 turbo three and a half times faster, as measured in [Check inside the engine](page:studies/engine-validation).

## How the engine plans its capacity

When it starts, the engine measures the processor cores and the memory its container may use, and plans from them:

| Value | How it is planned |
|---|---|
| Memory budget | Memory of the container × `ENGINE_MEMORY_SHARE` (0.8 by default) |
| Threads per slot | 4, or the number of cores when there are fewer than 4 |
| Slots by cores | Cores divided by the threads per slot |
| Slots by memory | (Budget − memory of the weights of every model picked − one transcription per preparing lane − 128 MB per download) divided by the memory one transcription needs |
| Slots | The smaller of the two, and at least 1 |
| Batch size | Twice the threads per slot, at most 16; 8 with 4 threads |

The memory figures of each model come from the catalogue: see [Models reference](page:reference/models).

An example with the default model (`cohere-transcribe-2.0-nano`: 2048 MB of weights, 768 MB per transcription) in a container with 16 cores and 30 GiB:

```text
budget           = 30 GiB × 0.8                 = 24 GiB (24576 MB)
threads per slot = 4
slots by cores   = 16 / 4                       = 4
slots by memory  = (24576 − 2048 − 768 − 256) / 768 = 27
slots            = the smaller of 4 and 27      = 4
batch size       = 4 × 2                        = 8
```

`GET /v1/operations/engine` shows the plan in use:

```json
{
  "device": "cpu",
  "cores": 16,
  "slots": 4,
  "slots_free": 3,
  "prepare_slots": 1,
  "prepare_slots_free": 1,
  "downloads": 2,
  "downloads_free": 1,
  "threads_per_slot": 4,
  "batch_size": 8,
  "memory_budget_bytes": 25769803776,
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

Three variables of the engine replace the planned values. `0`, the default, means "plan it".

| Variable | Replaces |
|---|---|
| `ENGINE_SLOTS` | The number of slots |
| `ENGINE_THREADS_PER_SLOT` | The threads of each slot |
| `ENGINE_BATCH_SIZE` | The regions per batch |

A value set by hand is used as it is: the engine does not check that it fits in the memory. [Deployment and sizing](page:guides/deployment-and-sizing) explains when to set them and gives the values the study measured.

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
