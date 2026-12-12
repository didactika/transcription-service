---
title: Decision
summary: The configuration the study chose and why, what it costs in memory and machine time, the alternatives it left open, and which value of ENGINE_MODEL corresponds to each model of the study.
order: 60
---

This page closes the section. It states the configuration that follows from the study, what it costs, what was left as an alternative, and how each model of the study appears in the service.

Every figure was measured as the [Overview of the study](page:studies/overview) describes: a workstation with an Intel Core i9-14900KF processor and no graphics card, the model in a container of 20 cores and 8 GB without swap. The *word error rate* (WER) is the share of words written wrong against a human transcript, as the mean of five languages on five-minute recordings of read speech. Speed is written `×` and reads as hours of audio per hour of clock. Memory is the resident memory of the process sampled every 0.2 seconds.

## The configuration chosen

| Aspect | Choice of the study | Page |
|---|---|---|
| Model | Cohere Transcribe 2.0 nano: 456 million parameters, Apache 2.0 licence | [Speech models](page:studies/speech-models) |
| Runtime | PyTorch on the processor, 32-bit weights | [Speech models](page:studies/speech-models#other-runtimes-for-cohere-transcribe) |
| Cutting the audio | Stretches of speech of at most 28 seconds, found by a voice detector | [Batching and parallelism](page:studies/batching-and-parallelism) |
| Batches | 4 pieces per batch, sorted by length first | [Batching and parallelism](page:studies/batching-and-parallelism#sorting-the-pieces-by-length) |
| Word times | From the model. Each subtitle starts 0.4 seconds earlier, to correct its constant delay | [Speech models](page:studies/speech-models#subtitle-timing) |
| Language | The language marks of the model itself; no second model | [Language identification](page:studies/language-identification) |
| Audio cleaning | None. Only the extraction of the audio as one channel at 16 kHz | [Audio cleaning](page:studies/audio-cleaning) |
| Process | One process with the model loaded once | [Batching and parallelism](page:studies/batching-and-parallelism#several-transcriptions-at-once) |
| Parallelism | 3 transcriptions at once with 6 threads each | [Batching and parallelism](page:studies/batching-and-parallelism#the-load-test) |
| Container | 20 cores, 8 GB, no swap | [Overview of the study](page:studies/overview#the-machine) |

## What it gives

| Measure | Reference setup | Chosen configuration |
|---|---|---|
| WER, mean of five languages | 8.21 % | 3.38 % |
| 95 % interval | 5.7 % to 11.1 % | 2.6 % to 4.4 % |
| Sentences skipped, of 125 | 3 | 0 |
| Speed, one transcription on 8 threads | 4.5× | 31.8× |
| Minutes of machine per hour of audio, one transcription | 13.3 | 1.9 |
| Peak memory, one transcription | 3.6 GB | 4.2 GB |
| WER in Spanish with noise and with other voices 10 dB below the speech | Not measured | 3.0 % and 4.4 % |
| Punctuation and capitals, F1 | 73.4 % and 86.2 % | 77.8 % and 88.1 % |
| Speed on a queue of ten real recordings, 3 × 6 | Not measured | 38.8× |

The *reference setup* is the configuration in use before the study: Whisper medium with `faster-whisper`, 8-bit weights, a beam of 5 and one piece at a time.

The chosen configuration makes less than half the errors, skips no sentence and is about seven times faster with the same 8 threads. It uses 0.6 GB more memory.

## Why

- **Accuracy.** It has the lowest WER of the 36 runs measured, and it skips no sentence.
- **Speed.** Sorted batches give 31.8× with one transcription on 8 threads, and three transcriptions at once use the 20 cores better than one with more threads.
- **Memory.** Three transcriptions at once share one copy of the model and fit in 8 GB: 5.0 GB sampled.
- **One model for everything.** The same model tells the language and gives the word times, so nothing else has to be loaded.
- **No other runtime does better.** The Rust runtime and llama.cpp are slower in the load test, and they lose the language or the word times.
- **Cleaning does not help.** No strategy lowers the errors consistently.

## What it costs

### Memory

| Part | Memory |
|---|---|
| Transcription, 3 × 6, sampled in the load test | 5.0 GB |
| Real peaks seen with 3 transcriptions at once | 6.4 GB |
| Limit of the container | 8 GB |

The load test ran a translation beside the transcription, in its own container, to load the machine as real use would. With the 2.0 GB sampled for that translation and 1.5 GB kept for the rest of a deployment, the total was 8.5 GB of the 12 GB of the machine the study planned for. With the peak of the translation instead, 2.7 GB, the total is 9.2 GB.

The real peaks are above the sampled ones. The study does not recommend any configuration whose sampled memory is within 1.5 GB of the limit.

### Machine time

| Step | Time per hour of audio |
|---|---|
| Extracting the audio | 4.8 seconds |
| Transcribing, three at once in the load test | 60 / 38.8 = 1.55 minutes |
| Transcribing with the reference setup, one at a time | 13.3 minutes |

The queue of the ten real recordings, about 4.3 hours of audio, took 6.6 minutes.

## Alternatives the study left open

None of these was chosen. Each is the answer to a different constraint.

| Alternative | What it gives | Why it was not chosen |
|---|---|---|
| Cohere Transcribe, sorted batches of 8 | 46.1× in the load test, 19 % more | 6.5 GB sampled, too close to the limit of 8 GB |
| Cohere Transcribe with the Rust runtime | The same text and times; 25.8× in the load test with one process of 8 threads | Two processes do not fit in 8 GB with full recordings. It does not return the language |
| Cohere Transcribe with llama.cpp | 1.6 GB per transcription instead of about 4 GB | 24.8× in the load test. No word times, no language |
| Whisper medium, batches of 8, beam 1 | 4.97 %, no sentence skipped, 10.4×, 4.5 GB | The option if the model has to stay Whisper. A third of the speed |
| Whisper large-v3 turbo, batches of 4, beam 1 | 4.41 %, 10.0×, 2.9 GB. The best with noise in Spanish (1.8 % to 2.1 %) and the closest subtitle timing without correction | A third of the speed, and about 10× with several at once |
| Parakeet-TDT 0.6B v3, 32-bit weights | 4.67 %, 19.7×, 3.4 GB. It writes the language it hears without being told | 9.4 % with noise. Only two at once fit in 8 GB |
| Parakeet-TDT 0.6B v3, int8 | 27.7×, 2.6 GB | One point more of WER, 5.69 % |

The service keeps several of these within reach: Whisper medium, Whisper large-v3 turbo and both Parakeet are in its catalogue. See [Choose a model](page:guides/choose-a-model).

## From the study to ENGINE_MODEL

The engine of the service ships a catalogue of models. `ENGINE_MODEL` names the one that transcribes. This table goes through every model of the study and says whether it is in the catalogue and under which name.

| Model in the study | Runtime and settings in the study | `ENGINE_MODEL` | Notes |
|---|---|---|---|
| Cohere Transcribe 2.0 nano | PyTorch, 32-bit weights | `cohere-transcribe-2.0-nano` | The default. The engine sorts the regions by length, as the chosen configuration does |
| Cohere Transcribe 2.0 nano | Rust + libtorch | Not included | One process per transcription: three do not fit in 8 GB. No language returned |
| Cohere Transcribe 2.0 nano | llama.cpp with GGUF | Not included | No word times, no language, long audio rejected, experimental when measured |
| Cohere Transcribe 2.0, the large model | PyTorch, bf16 | Not included | Stopped in the probe: 0.88 times real time |
| Qwen3-ASR 1.7B | PyTorch, bf16 | Not included | Stopped in the probe: 0.98 times real time |
| Granite Speech 5.0 2B | PyTorch, bf16 | Not included | Stopped in the probe: 0.3 times real time. Italian is not among its languages |
| Rumble 2 Flash | PyTorch, 32-bit weights | `rumble-2-flash` | 4.07 %, 11.3×, 4.1 GB. In the engine it gives no word times and does not tell languages |
| Qwen3-ASR 0.6B | PyTorch, 32-bit weights | Not included | Slower and less accurate than Whisper large-v3 turbo, with more memory: 5.55 % at 5.3× with 5.2 GB, against 4.41 % at 10.0× with 3.9 GB |
| Parakeet-TDT 0.6B v3 | ONNX, 32-bit weights | `parakeet-tdt-0.6b-v3` | 4.67 %, 19.7×, 3.4 GB |
| Parakeet-TDT 0.6B v3 | ONNX, int8 | `parakeet-tdt-0.6b-v3-int8` | 5.69 %, 27.7×, 2.6 GB |
| Canary 1B v2 | ONNX, int8 | `canary-1b-v2-int8` | 5.10 %, 8.0×, 3.6 GB |
| Whisper large-v3 turbo | `faster-whisper`, int8 | `whisper-large-v3-turbo` | The engine runs it with a beam of 1 and in batches, the settings that gave 4.41 % at 10.0× |
| Whisper large-v3 turbo | `faster-whisper`, 32-bit weights | Not a catalogue entry | 4.19 %, at 4.5× and 6.3 GB. A catalogue of your own can set `compute_type` to `float32` |
| Whisper large-v3 turbo | OpenVINO, int8 | Not included | 4.95 % at 8.2×, with one sentence skipped: no better than `faster-whisper` |
| Whisper large-v3 turbo | `whisper.cpp`, 5 bits | Not included | 38.28 %: it repeats text in English |
| Whisper large-v3 | `faster-whisper`, int8 | `whisper-large-v3` | 4.52 % at 5.6× with a beam of 1 and batches of 8, and 7.7 GB of peak memory in the study |
| Whisper medium | `faster-whisper`, int8 | `whisper-medium` | The engine runs it with a beam of 1 and in batches: 4.97 % at 10.4×. The reference setup of the study, with a beam of 5 and one piece at a time, gave 8.21 % at 4.5× |
| Whisper small | `faster-whisper`, int8 | `whisper-small` | 9.08 % at 13.9× in the study, with a beam of 5 and one piece at a time. Not measured the way the engine runs it |
| Whisper base | Measured only as a language detector | `whisper-base` | 100 % of the clips of 10 seconds; 308 ms per clip of 30 seconds |
| Whisper tiny | Measured only as a language detector | `whisper-tiny` | 100 % of the clips of 10 seconds; 202 ms per clip of 30 seconds. The engine loads it to tell languages next to any main model other than Cohere Transcribe |
| ECAPA VoxLingua107 | Language detector | Not included | No more accurate than Whisper tiny, slower (569 ms against 202 ms) and with more memory (1.2 GB against 0.8 GB) |

The models the study examined and did not run are listed, each with its reason, in [Speech models](page:studies/speech-models#models-and-settings-not-measured). None of them is in the catalogue.

A model that is not in the catalogue can still be run if one of the adapters of the engine handles its format. See [Add your own model](page:guides/add-your-own-model).

## Where the service differs from the study

The service follows the decision, with these differences. None of them was measured by the study.

| Subject | Study | Service |
|---|---|---|
| Slots, threads and batch | 3 transcriptions of 6 threads, batches of 4 | By default the engine plans from the cores and the memory of its container: at most 4 threads per slot, and batches of twice the threads. To use the point of the study set `ENGINE_SLOTS=3`, `ENGINE_THREADS_PER_SLOT=6` and `ENGINE_BATCH_SIZE=4` |
| What runs at once | Three whole recordings | Windows of about ten minutes of a medium. Each slot of the engine works on one window |
| Language | One per recording, from 3 windows of 20 seconds | One per region, from its first 10 seconds (`LANGUAGE_SAMPLE_SECONDS`) |
| Detector next to other models | Not part of the decision | `whisper-tiny`, loaded next to any main model other than Cohere Transcribe |
| Several models | One model | One main model, and optionally other models for some languages (`ENGINE_LANGUAGE_ROUTES`) |

See [Reproducing the study's operating point](page:guides/deployment-and-sizing#reproducing-the-studys-operating-point) and [Windows and capacity](page:concepts/windows-and-capacity).

## Before relying on these figures

The limits of the study apply to this decision: read speech, five languages, processors only, one test machine whose cores are faster than those of the machine the study planned for, sampled memory. They are described in [Limits of the study](page:studies/overview#limits-of-the-study). The order between the models holds on another machine; the absolute speeds do not. Measure your own machine before fixing the slots and the threads by hand.

How each model behaves inside the engine of this service, with real weights, from the audio to the timed words, is measured in [Check inside the engine](page:studies/engine-validation).
