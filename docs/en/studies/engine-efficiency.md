---
title: Efficiency of the engine
summary: "The speech engine measured in a container like the production one, 20 cores and 6 GiB, with its own plan: the memory of each part, the speed of every split of the cores, the threads that spin, the memory of long media, media without a language, a long queue, and the configuration chosen from it."
order: 57
---

The study measured the models with its own test program, and [Check inside the engine](page:studies/engine-validation) measured each model through the engine, one transcription at a time. This page measures the engine the way production runs it: in a container of 20 cores and 6 GiB, with several slots, an analysis lane and downloads at once, fed by a program that behaves like the `worker`. It answers how much memory each part takes, which split of the cores gives the most audio per hour within that memory, whether threads burn cores while they wait, and what the plan of the engine should count on.

## How it was measured

| Item | What was used |
|---|---|
| Machine | The workstation of the study: Intel Core i9-14900KF, no graphics card. Its 20 first logical processors, given to the engine, are 8 performance cores with two threads each and 4 efficiency cores; other work ran on the 12 others during the measurements |
| Container | `--cpus 20 --cpuset-cpus 0-19 --memory 6g --memory-swap 6g`: 20 cores and 6 GiB without swap, as in production. Read-only root file system and the audio cache on a disk volume, as in the Kubernetes base |
| Engine | The image of this repository, `cohere-transcribe-2.0-nano`, weights from a local volume |
| Audio | Public-domain recordings of read speech in Spanish (LibriVox), cut or joined into media of 5, 20 and 60 minutes, 3 and 12 hours, as MP3; and a video of 20 minutes, 720p H.264 with AAC audio |
| Queue | Eight media at once, 195 minutes in all: two of 60 minutes, three of 20 and three of 5, each with the language given (`es`) unless said otherwise |
| Caller | A program that does what the `worker` does: a request is let in while the prepared reserve (the slots) and the pipeline (slots plus reserve) have room, as many plans at once as downloads, windows of 600 seconds shared fairly between the requests |
| Samples | Every half second: the memory of the container (anonymous memory, the part that cannot be given back, and `memory.peak`, every page charged to it), the processor time it used, and the threads of its processes that were running or ready to run |

Read the figures with three cautions:

- **Speed varies between runs.** The same split gave between 30.8 and 39.1 hours of audio per hour on three runs, depending on what ran on the other 12 processors at the time. Comparisons are made between runs one after the other, and repeated.
- **Threads are not cores here.** Two slots of 8 threads share 8 performance cores with two threads each: one slot alone ran at 20 to 24 times real time, two at once at about 14 each.
- **Anonymous memory is the part that matters.** The kernel gives back the cached pages of the weights and of the audio before it runs out of memory; it cannot give back the anonymous memory. `memory.peak` counts both, so it bounds the anonymous memory from above.

## Memory of each part

| Part | Measured | Figure of the plan |
|---|---|---|
| Model loaded, waiting | 2031 MiB: the weights in 32 bits and the runtime | `memory_mb` 2048 MB |
| One transcription, one call of the model | Grows with the batch: 173 MiB more for one region of 28 seconds, 344 for two, 861 for four, 1552 for eight, 3171 for sixteen | — |
| One transcription, slots at once | 990 to 1205 MiB per slot with two slots, up to 1194 with three, batches of 8 | `slot_memory_mb` 1280 MB (was 768) |
| Analysis lane, voice only | 95 MiB for 5 minutes, 187 for an hour, 123 for three hours, 258 for twelve hours | — |
| Analysis lane, languages identified | 705 MiB for an hour of audio, of which 501 are the model telling the language of 8 regions at once | `analysis_memory_mb` 768 MB (was the memory of a transcription) |
| Download | ffmpeg: 12 MiB of its own for audio, 16 MiB for the 720p video; 52 to 57 MiB counting the shared libraries | 64 MB (was 128 MB) |
| Memory kept after work | 2750 to 3100 MiB after a queue, against 2031 before it: freed memory the process keeps and uses again, not memory that keeps growing (see the long queue below) | — |

### The audio of long media

Before this change the analysis lane read the whole audio of a medium into memory, and the voice detector copied it several times more, to find its speech. The same media through the engine before and after:

| Medium | Before | After |
|---|---|---|
| 5 minutes | 120 MiB | 95 MiB |
| 1 hour | 849 MiB | 187 MiB |
| 3 hours | 2242 MiB | 123 MiB |
| 12 hours, the longest the engine accepts | The engine ran out of its 6 GiB and was stopped (`memory.peak` 6144 MiB) | 258 MiB, 87 seconds |

The voice detector now reads the cache in chunks of five minutes. Its probabilities are the same to the bit; a test compares them with the old way on every boundary of a chunk.

## Splits of the cores

Each row is the queue of 195 minutes with the slots, threads and batch fixed by hand. The downloads and the analysis lane take the cores the slots leave: 3 × 6 leaves one download and one analysis thread, 3 × 5 three downloads and two threads. Four slots of five threads are not in the table: with them no core is left for the analysis lane and the downloads, and the engine cuts them to 4 × 4.

| Split | Batch | Hours of audio per hour, each run | Cores busy | Threads ready to run | Anonymous memory, highest | `memory.peak` | Mean wait of a request |
|---|---|---|---|---|---|---|---|
| 2 × 8 | 8 | 30.3, 29.2, 30.9 | 15.2 | 15.4 | 4442 MiB | 5057 MiB | 309 to 328 s |
| 2 × 8 | 4 | 31.7 | 15.5 | 15.6 | 3484 MiB | 3875 MiB | 311 s |
| 3 × 6 | 4 | 31.7 | 16.9 | 17.1 | 3605 MiB | 4081 MiB | 303 s |
| 3 × 5 | 4 | 33.9 | 14.3 | 14.5 | 3816 MiB | 4303 MiB | 261 s |
| 4 × 4 | 4 | 32.2 | 14.1 | 14.5 | 4094 MiB | 4660 MiB | 276 s |
| 3 × 6 | 8 | 39.1, 30.8, 35.1 | 16.8 | 17.2 | **5612 MiB** | **6074 MiB** | 244 to 320 s |

- **Three slots with batches of 8 do not fit in 6 GiB.** They were the fastest on average, but one run reached 5612 MiB of anonymous memory and 6074 MiB of the 6144 MiB of the container: a little more, such as a long region in every slot at once or an analysis lane identifying languages, and the engine is stopped.
- **The splits that fit with room are no faster than 2 × 8 with batches of 8.** Batches of 4 halve the memory of a slot, but with them three or four slots gave 31.7 to 33.9 hours per hour, within the variation between runs of 2 × 8 (29.2 to 30.9).
- **No slot waited while there was work.** In every run the slots were busy from the first window to the last; the share of slot time left idle was 0 % to 2.4 %.

The production container therefore keeps 2 slots of 8 threads with batches of 8, the plan the engine makes by itself; the change is that it now makes it from measured figures, so that it never plans the third slot.

## Threads that spin

PyTorch and CTranslate2 run their threads with OpenMP. By default an OpenMP thread that has finished its part does not sleep: it spins for a while, waiting for the next operation, and stays ready to run. The decoder of a transcription runs thousands of small operations, so the threads of a slot hardly ever sleep. `OMP_WAIT_POLICY=PASSIVE` makes them sleep while they wait.

| Run | Policy | Hours of audio per hour | Cores busy | Threads ready to run |
|---|---|---|---|---|
| 1 slot of 8 threads, 20 minutes | By default | 17.7 | 7.7 | 7.7 |
| 1 slot of 8 threads, 20 minutes | `PASSIVE` | 16.6 | 4.2 | 4.2 |
| 1 slot of 8 threads, 20 minutes | `ACTIVE` | 20.7 | 7.7 | 7.8 |
| 3 × 6, batches of 8, the queue | By default | 30.8 | 16.7 | 17.2 |
| 3 × 6, batches of 8, the queue | `PASSIVE` | 29.7 | 9.8 | 10.5 |
| The plan of the engine, 2 × 8, the queue, first pair | By default | 27.1 | 15.1 | 15.3 |
| The plan of the engine, 2 × 8, the queue, first pair | `PASSIVE` | 24.7 | 8.2 | 8.9 |
| The plan of the engine, 2 × 8, the queue, second pair | `PASSIVE` | 38.9 | 8.3 | 8.7 |
| The plan of the engine, 2 × 8, the queue, second pair | By default | 40.1 | 15.3 | 15.4 |
| The plan of the engine, 2 × 8, the queue, third block | `GOMP_SPINCOUNT=10000` | 43.9 | 12.5 | 12.7 |
| The plan of the engine, 2 × 8, the queue, third block | `PASSIVE` | 40.7 | 8.3 | 8.4 |
| The plan of the engine, 2 × 8, the queue, third block | By default | 41.0 | 15.4 | 15.5 |
| The plan of the engine, 2 × 8, the queue, third block | `GOMP_SPINCOUNT=10000` | 44.5 | 12.6 | 12.7 |

With threads that sleep, a slot of 8 threads uses 4.2 cores instead of 7.7 for 6 % less speed, and three slots put 10.5 threads in the load of the node instead of 17.2 for 3.5 % less. With the plan of the production container, two pairs of runs one after the other gave 3 % and 9 % less speed for 43 % fewer busy cores and threads ready to run: 8.2 to 8.9 instead of 15.1 to 15.4. On a node shared with other services, which reached a load of 45 with 30 cores, those 7 threads go back to the rest. No runtime spins once the work is over: after every queue the engine used 0.01 cores.

The spinning of OpenMP by default is not even the fastest: a thread that spins takes the other thread of its core from a thread that works. A short spin, `GOMP_SPINCOUNT=10000` (about a tenth of a millisecond instead of about three), was 7 % to 9 % faster than both, with 12.6 cores busy. Per core busy, sleeping threads do the most work: 4.9 hours of audio per hour per core, against 3.5 with the short spin and 2.7 by default. The engine sleeps by default, because it shares its node; on a node of its own, `GOMP_SPINCOUNT=10000` in its environment trades 4 more busy cores for 8 % more speed (an explicit `GOMP_SPINCOUNT` wins over the policy).

The sessions of ONNX Runtime with several threads (Parakeet and Canary) now do not spin either (`session.intra_op.allow_spinning` 0). They were not measured here: they are not the default model. The voice detector runs on one thread and has no team to spin.

### Memory of malloc

Limiting the memory pools of the C library to two (`MALLOC_ARENA_MAX=2`) left the highest anonymous memory of 3 × 6 with batches of 8 where it was, 4882 MiB against 4799 to 5612 MiB, at 31.2 hours per hour. The memory of a slot is memory PyTorch uses, not memory the library keeps, so the setting was not adopted.

## A long queue

Twenty-four media at once, 540 minutes in all (six each of 60, 20 and 5 minutes, and six more of 5), through the engine with this change and its own plan, 2 slots of 8 threads:

| Measure | Result |
|---|---|
| Hours of audio per hour | 31.0: the 540 minutes in 17.4 minutes |
| Cores busy, threads ready to run | 8.6 and 9.3 |
| Slot time left idle while work was waiting | 0 %; no call refused for a full engine |
| Anonymous memory, highest | 4643 MiB; `memory.peak` 5391 MiB of 6144 |
| Anonymous memory after every fourth request | 2754, 3055, 3105, 2993, 3149, 3409 MiB, and 2997 MiB once the queue was over: it moves with the work and does not grow |
| Audio cache on disk | At most 266 MiB in 4 files (the media being prepared and transcribed); nothing left once the queue was over |
| Wait of a request for its first window | 509 s on average, 1023 s at most: the requests at the end of the queue wait for the slots, as the fair share and the prepared reserve intend |

## Media without a language

When a request gives no language, the analysis lane tells the language of each region from its first 10 seconds. With the default model, Cohere Transcribe does it on the 2 threads of the lane; the engine can load Whisper tiny for it instead (`ENGINE_LANGUAGE_MODEL=whisper-tiny`).

| Medium of one hour, languages not given | Time to tell the languages | Memory of the lane |
|---|---|---|
| Cohere Transcribe tells them | 214.8 s | 691 MiB |
| Whisper tiny tells them | 24.5 s | 234 MiB, and 192 MB more for its weights |

The two slots transcribe an hour in about 140 seconds, so with Cohere Transcribe telling the languages the analysis lane, not the slots, sets the pace: a queue of 160 minutes without languages ran at 13.7 hours of audio per hour, with the slots idle 23 % of the time and media waiting up to 468 s to be analysed. The same queue with Whisper tiny telling the languages ran at 37.5 hours of audio per hour, with no slot idle: the lane told the languages of an hour in 12.7 to 15.9 s. With its own figure for the analysis lane (`analysis_memory_mb` 256), loading Whisper tiny beside Cohere Transcribe keeps the 2 slots of the production container (5184 MiB planned of 5529). This page measures speed, not accuracy: the [study of language identification](page:studies/language-identification) found Whisper tiny as accurate as the larger detectors from 10 seconds of speech, and Cohere Transcribe right more often on the short stretches of whole lessons.

To keep the accuracy of Cohere Transcribe and shorten that wait, give the lane 4 threads. Two lessons of 27.2 and 22.5 minutes, one after the other, in a container of 20 cores and 6 GiB with `LANGUAGE_CANDIDATES=es,en,fr,pt,it`:

| Who tells the languages | Plan | Time to tell the languages | Time to transcribe | Highest memory |
|---|---|---|---|---|
| Cohere Transcribe, 2 threads (default) | 2 slots of 8 threads | 69.4 s and 44.2 s | 44 s and 34 s | 4348 MiB |
| Cohere Transcribe, `ENGINE_ANALYSIS_THREADS=4` | 2 slots of 7 threads | 38.9 s and 24.7 s | 42 s and 33 s | 4181 MiB |
| Whisper tiny, 2 threads | 2 slots of 8 threads | 6.8 s and 4.0 s | 53 s and 35 s | 4247 MiB |

With 4 threads the lane tells the languages of these lessons in a little over half the time. The text is the same as with 2 threads. With Whisper tiny, the first lesson fell into a repetition loop and left two stretches for review; with Cohere Transcribe, neither lesson did.

Two lessons one after the other do not show what a full queue does. Twelve lessons sent at once, 4.13 hours of audio, in the same container:

| | Whisper tiny, any language, 2 threads | Cohere Transcribe, `LANGUAGE_CANDIDATES=es,en,fr,pt,it`, `ENGINE_ANALYSIS_THREADS=4` |
|---|---|---|
| Plan | 2 slots of 8 threads | 2 slots of 7 threads |
| Time for the queue | 414 s | 560 s |
| Audio per hour | 35.9 h | 26.6 h |
| Slots idle | 6 % | 22 % |
| Time to tell the languages of a lesson | 2.9 to 12 s | 20 to 78 s |
| Lessons with a language nobody speaks in them | 4 of 12 | 0 of 12 |

The lane still sets the pace of a full queue: the accuracy of Cohere Transcribe costs 35 % more time there. A request that gives its language skips this step and pays nothing.

Fixing 8 threads per slot beside those 4 analysis threads (`ENGINE_SLOTS=2`, `ENGINE_THREADS_PER_SLOT=8`, `ENGINE_BATCH_SIZE=8`) does not change the pace: the queue took 537 s and 565 s in two runs, against 546 s and 560 s with the 7 threads of the plan, and the slots were as idle. The engine took 4390 MiB of anonymous memory at most.

## What changed in the engine

| Finding | Change |
|---|---|
| The audio of a medium was read whole, several times, to find its speech; twelve hours ran the engine out of memory | The voice detector reads the cache in chunks; the analysis lane takes the same memory for any length |
| OpenMP threads spin between the operations of the decoder | `OMP_WAIT_POLICY=PASSIVE` unless the environment sets it; ONNX Runtime sessions without spinning |
| The memory figures of the plan were not measured: 768 MB per transcription where one takes up to 1.2 GiB, and the memory of a transcription for an analysis lane that takes 705 MiB | `slot_memory_mb` 1280 and `analysis_memory_mb` 768 for Cohere Transcribe, 64 MB per download; `ENGINE_MEMORY_SHARE` 0.9, since the figures are peaks |
| Whisper tiny as the language model was planned with the memory of a transcription, which cut a 6 GiB engine to one slot | `analysis_memory_mb` 256 for Whisper tiny |
| Slots set by hand could exceed the memory without notice | The log line of the plan gives the memory it counts on, and warns when it passes the budget |
