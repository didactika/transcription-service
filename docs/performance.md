# Performance

What the service does with a machine, measured, and how to measure it again. The figures
below were taken on a workstation with 32 cores and 24 GiB of memory for Docker, with the
images of this version, PostgreSQL 17 and the speech engine with a model without weights
(`ENGINE_MODEL=fake`): they measure everything but the model itself, that is, what the
service adds around it.

## The control plane is not the bottleneck

40 transcriptions of a medium of 192 seconds (a WAV of 6 MB, two languages, 30 regions of
speech), asked for at once, with one API, one worker (`WORKER_CONCURRENCY=4`) and one
engine:

| Figure | Value |
|---|---|
| The 40 requests accepted | 310 ms |
| All 40 completed (plan, 4 windows each, assembly, events, release) | 11.9 s |
| Audio handled | 2.13 hours |
| Hours of audio per hour of clock, without the model | about 650 |
| Memory of the API, the worker and the engine after the run | 88 MiB, 130 MiB, 116 MiB |

So with a real model the speed of the service is the speed of the model on the cores the
engine has: the plan reads the audio once with ffmpeg and finds the speech, and the rest
is bookkeeping that costs a few milliseconds per window.

## A crash repeats only what was running

12 transcriptions asked for, then the worker and the engine killed (`SIGKILL`) 1.5 seconds
later, with 6 requests transcribing and one assembling, and both started again:

| What | Result |
|---|---|
| Requests completed | 12 of 12 |
| Results | 12, one per request |
| `transcription_completed` per request | exactly one |
| Jobs left reserved by the dead worker | 7, taken again when their lease expired (five minutes) |
| Work done twice | none: the windows already saved were skipped |

## The engine

| Figure | Value |
|---|---|
| Image | 2.5 GB (CPU PyTorch, transformers, ONNX Runtime for Silero, ffmpeg) |
| Plan on this machine | 8 slots of 4 threads, batch of 8, budget of 80 % of the memory of the container |
| Full engine | Answers `429` with `Retry-After` at once; the window waits without spending an attempt |

The speed of a real model depends on the model and the machine: measure it with your
model and your media with the script below, and set `WORKER_CONCURRENCY` so that all the
workers together ask for about as many windows as the engine has slots.

## How to measure

```bash
docker compose -f etc/compose/docker-compose.yaml up -d          # or any deployment
BASE_URL=http://127.0.0.1:3000 TOKEN=svk_bench.… \
  MEDIA_URL=https://media.example.org/lesson.wav MEDIA_SECONDS=192 COUNT=40 \
  node tools/bench.mjs
```

It prints how long the requests took to be accepted and to complete, and the hours of
audio per hour of clock. `GET /v1/operations/metrics` gives the average time of each call
to the engine, and `GET /v1/operations/engine` its slots.
