---
title: Deployment and sizing
summary: How many processes of each kind to run, how many cores and how much memory the engine needs, how the figures relate, and the specifics of Docker Compose, Kubernetes, network policies and updates.
order: 90
---

This guide is for whoever runs the service in production. It explains what each piece costs, how to size the engine, which is where nearly all the cost is, and what the provided Compose file and Kubernetes manifests set up.

## What to run

| Piece | How many | Needed when |
|---|---|---|
| `api` | One or more. It keeps no state, so any number can run behind a load balancer | Always |
| `worker` | One or more. Workers share the queue and never do the same job twice | Always |
| Engine | One in the provided manifests | Always |
| `subscriber` | One | Orders are sent through the message bus |
| `publisher` | One | `EVENTS_ENABLED=true` |
| Migration job | Runs once per version and ends | On installation and on every update |
| PostgreSQL | One database | Always |
| RabbitMQ | One broker | Orders or events are used |

The four processes of the control plane are the same image started with a different entry point.

## What each piece costs

The control plane is light. In a measurement with the images of version 1.0.0 on a workstation with 32 cores, 40 transcriptions of a medium of 192 seconds asked for at once with one API, one worker and one engine running a model without weights were all completed in 11.9 seconds, about 650 hours of audio per hour of clock. After the run the API used 88 MiB, the worker 130 MiB and the engine, without a model, 116 MiB.

The conclusion of that measurement is that the speed of the service is the speed of the model on the cores the engine has. Sizing the service means sizing the engine.

| Piece | Request and limit in the Kubernetes base |
|---|---|
| `api` | 0.1 core and 192 Mi requested, limit 512 Mi |
| `worker` | 0.1 core and 256 Mi requested, limit 768 Mi |
| `subscriber`, `publisher` | 0.05 core and 128 Mi requested, limit 256 Mi each |
| Engine | 4 cores and 12 Gi requested, limit 4 cores and 16 Gi |

## Sizing the engine

The engine plans its work from three things: the cores of its container, the memory of its container and the models it loads. [Windows and capacity](page:concepts/windows-and-capacity) explains the plan; this section applies it.

### The formulas

```text
analysis threads = ENGINE_ANALYSIS_THREADS (2), the lanes together at most cores / 4
slots by cores   = (cores − analysis lanes × analysis threads) / (4 + 1)    (4 threads to plan with, 1 core for the download of each slot)
slots by memory  = (memory × ENGINE_MEMORY_SHARE − weights of all models − memory of each analysis lane − 64 MB per download)
                   / (memory per transcription + 64 MB)
slots            = the smaller of the two, at least 1
downloads        = slots
threads per slot = (cores − analysis lanes × analysis threads − downloads) / slots, at most 8
```

Every thread the engine runs is in these formulas: the threads of the slots, those of the analysis lanes, and one per download, since ffmpeg runs with `-threads 1`. Their sum never passes the cores of the container, unless `ENGINE_THREADS_PER_SLOT` is fixed by hand: the downloads then come on top. [Windows and capacity](page:concepts/windows-and-capacity#where-the-threads-go) explains where each thread goes.

The weights and the memory per transcription of each model are in the [Models reference](page:reference/models). With several models, the weights add up and the memory per transcription is that of the hungriest one.

### Worked examples with the default model

`cohere-transcribe-2.0-nano`: 2048 MB of weights, 1280 MB per transcription, 768 MB per analysis lane, `ENGINE_MEMORY_SHARE` 0.9, one analysis lane.

| Container | Budget | Analysis threads | Slots by cores | Slots by memory | Slots × threads | Downloads | Threads of the engine |
|---|---|---|---|---|---|---|---|
| 4 cores, 8 GiB | 7372 MB | 1 | 1 | 3 | 1 × 2 | 1 | 4 |
| 8 cores, 8 GiB | 7372 MB | 2 | 1 | 3 | 1 × 5 | 1 | 8 |
| 16 cores, 16 GiB | 14745 MB | 2 | 2 | 8 | 2 × 6 | 2 | 16 |
| 20 cores, 6 GiB (production) | 5529 MB | 2 | 3 | 2 | 2 × 8 | 2 | 20 |
| 20 cores, 8 GiB | 7372 MB | 2 | 3 | 3 | 3 × 5 | 3 | 20 |
| 32 cores, 16 GiB | 14745 MB | 2 | 6 | 8 | 6 × 4 | 6 | 32 |

With this model the cores are usually the limit; in the production container of 20 cores and 6 GiB the memory is, and the cores a third slot would have used go to the two slots there are. That third slot was measured: it brought the engine within 70 MiB of its limit ([Efficiency of the engine](page:studies/engine-efficiency)). With heavier models, or several models, the memory becomes the limit more often: read `slots` and `thread_budget` in `GET /v1/operations/engine` after every change.

### What the study measured

The study behind the default model ran it on a workstation with an Intel Core i9-14900KF processor, in a container limited to 20 cores and 8 GB without swap, on ten real recordings of lessons that add up to 4.3 hours. Speed is given in hours of audio transcribed per hour of clock, and memory is the resident memory of the process sampled every 0.2 seconds.

| Transcriptions at once × threads each | Batch | Speed | Peak memory |
|---|---|---|---|
| 3 × 6 | 4, sorted | 38.8 hours per hour | 5.0 GB |
| 3 × 6 | 8, sorted | 46.1 hours per hour | 6.5 GB |

Two more findings of the study matter for sizing. They come from other runs, in the same container, in which each transcription was given about five minutes of audio:

- **More threads for one transcription do not help beyond a point.** One transcription ran at 22.0 hours per hour with 4 threads, 31.8 with 8, 20.5 with 12 and 17.7 with 20. Cores are better spent on more transcriptions at once than on more threads each.
- **More transcriptions at once need memory, and too many slow everything down.** On the 20 cores, 3 at once with 6 threads gave 38.6 hours per hour with 4.5 GB, 4 with 5 threads gave 38.9 with 5.9 GB, and 5 with 4 threads gave 26.1 with 6.5 GB.

The operating point of the study is 3 transcriptions at once with 6 threads each and batches of 4: batches of 8 came too close to the 8 GB limit. It also notes that peaks of 6.4 GB were seen with three transcriptions at once, above the sampled 5.0 GB. The details are in [Batching and parallelism](page:studies/batching-and-parallelism).

### Reproducing the study's operating point

The plan of the engine by default is 4 threads per slot to plan with and batches of 8, which is not the operating point of the study. The study measured the model alone, without downloads or an analysis lane next to it, so its 3 transcriptions of 6 threads take 18 of 20 cores and leave too few for the rest: with 3 downloads and 2 analysis threads the engine runs 23 threads for 20 cores. To run that point with 6 threads per slot in a container of 20 cores and 8 GB, give the downloads and the analysis one core each:

```bash
ENGINE_SLOTS=3
ENGINE_THREADS_PER_SLOT=6
ENGINE_BATCH_SIZE=4
ENGINE_DOWNLOADS=1
ENGINE_ANALYSIS_THREADS=1
```

3 × 6 + 1 + 1 = 20 threads for 20 cores. One download at a time is enough while the media last less than the windows take to transcribe. Values set by hand are used as they are, except threads per slot that do not fit the cores; the engine does not refuse slots that do not fit in the memory, but its log says so ("more memory than the budget"). Leave them at `0` unless you have measured your own machine. This point needs 8 GB: in the production container of 6 GiB, three slots with batches of 8 reached 6074 MiB of 6144 MiB, and three with batches of 4 were no faster than the two slots the engine plans ([Efficiency of the engine](page:studies/engine-efficiency)).

### Cores the engine counts

The engine reads the processor limit of its own container. When the container has no processor limit, it counts every core it is allowed to run on, which on a shared node is every core of the node.

> [!IMPORTANT]
> Give the engine a processor limit, as the Kubernetes base does (4 cores), and keep it whenever you change its resources. Without one, on a node shared with other workloads, the engine plans its threads for every core of the node and competes with them for those cores.

### Disk

| Space | Size | Notes |
|---|---|---|
| Weights of the models (`MODEL_DIR`) | The Kubernetes base claims 20 Gi | A persistent volume, so that a restart does not download again |
| Audio cache (`ENGINE_CACHE_DIR`) | About 115 MB per hour of medium being worked on; 20 GB by default | Temporary space. In Compose it is a memory file system (tmpfs): what it holds is kept in memory, not on disk |

## Matching workers to the engine

Nothing to match: the worker reads the slots of the engine and never sends it more calls than it has slots. `WORKER_CONCURRENCY` is `0` by default, which means "as many windows as the engine has slots"; set it only to use fewer. Several workers can run together: a job is never taken by two of them, and an answer that the engine is full only makes the job wait.

Keep **one** engine replica per deployment. The audio a plan prepares stays in the cache of the replica that prepared it, so every window of that medium must reach the same replica. Grow the engine with more cores and memory, not with more replicas.

The engine plans its slots with the formulas above: the cores left after the analysis lanes and one core per download, and the memory left after the models, bound the slots, which then share out the cores left. The cores are the CPU limit of its container, so give it the same request and limit; with a limit higher than the request it plans for cores the node may not give it.

## More throughput

| To get | Do |
|---|---|
| More transcriptions per hour | Give the engine more cores, and memory for the extra slots; the worker follows by itself |
| Less work repeated after a crash | Lower `WINDOW_SECONDS` |
| Urgent requests first | Send them with `priority: high` |
| More API traffic | Add `api` processes |

The provided manifests run one engine. The sources of the service do not describe running several engines behind one address.

To know what your machine gives with your model and your media, measure it. The repository has a script that asks for a number of transcriptions at once and prints the hours of audio per hour of clock:

```bash
BASE_URL=http://127.0.0.1:3000 TOKEN=svk_bench.… \
  MEDIA_URL=https://media.example.org/lesson.wav MEDIA_SECONDS=192 COUNT=40 \
  node tools/bench.mjs
```

## Docker Compose specifics

| Topic | What the file does |
|---|---|
| Engine memory | Limited by `TRANSCRIPTION_ENGINE_MEMORY` (16g). The engine plans from this limit |
| Engine cores | No limit: the engine counts every core of the host |
| Audio cache | A memory file system at `/tmp`, sized by `TRANSCRIPTION_ENGINE_CACHE_SIZE` (20g) |
| Weights | The `models` volume, mounted at `/models` |
| Events | RabbitMQ, the subscriber and the publisher start only with `--profile events`; also set `EVENTS_ENABLED=true` |
| Ports | Only the API is published, on `TRANSCRIPTION_PORT` (3000). The engine publishes none |
| Hardening | Read-only root file system, no capabilities, no new privileges |
| Example values | `WORKER_CONCURRENCY=4`, `EVENTS_ENABLED=false`, `PUBLIC_BASE_URL=http://localhost:3000` |

For production with Compose: set real passwords, put a reverse proxy with TLS in front of the API, set `PUBLIC_BASE_URL` to the public address and `TRUST_PROXY=true`, and back up the `postgres-data` volume.

## Kubernetes specifics

| Topic | What the base does |
|---|---|
| API | 2 copies, rolled out one at a time without losing capacity; readiness on `/health/ready`, liveness on `/health/live`; a disruption budget keeps at least one up |
| Worker | 1 copy; 60 seconds to finish on shutdown |
| Engine | 1 copy, replaced by stopping the old one first (`Recreate`); 120 seconds to finish on shutdown; up to 15 minutes to become ready the first time |
| Weights | A claim of 20 Gi, `ReadWriteOnce`, mounted at `/models` |
| Audio cache | An `emptyDir` of at most 20 Gi at `/tmp` |
| Migrations | A job, retried up to 3 times, removed one hour after it ends |
| Secrets | `transcription-service-env` (`DATABASE_URL`, `RABBITMQ_URL`), `transcription-service-keys` (`keys.json`), `transcription-service-engine` (`token`) |
| Configuration | Config maps `transcription-service-config` and `transcription-service-engine-config` |
| Hardening | Non-root user, read-only root file system, no capabilities, default seccomp profile, no service account token |

Change the sizes in your overlay: the `resources` of the engine, the size of the claim and of the cache, the number of copies of the API and of the worker.

## Network policies

The base applies three policies. [Security](page:concepts/security#network) explains the reasons.

| Policy | Applies to | Allows in |
|---|---|---|
| `transcription-service` | The API pods | Port 3000, from pods of the same namespace and from the namespace named `ingress` |
| `transcription-service-engine` | The engine pods | Port 8090, only from the API and worker pods |
| `transcription-service-no-ingress` | Worker, publisher and subscriber pods | Nothing |

If your ingress controller lives in a namespace with another name, change the selector of the first policy in your overlay. The policies limit incoming connections only; the engine still needs to reach the hosts of the media, and Hugging Face the first time it starts.

## Updating

1. Read the changelog of the new version.
2. Apply the database migrations with the migration image of the new version, before the new processes start.
3. Roll out the control plane. Work in progress is kept: jobs stay in the queue of PostgreSQL and are taken again.
4. Roll out the engine. While it restarts, windows are retried later; windows whose audio the engine lost have their medium prepared again.

On shutdown the engine stops taking requests and finishes those in flight, and a worker gives the jobs it holds a short time to finish. Jobs that did not finish stay reserved and are taken again when their reservation expires, five minutes with the default settings.

A new version of the engine that pins another revision of a model downloads it at start-up, so allow for that time and for the network access.
