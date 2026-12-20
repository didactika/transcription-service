---
title: Choose a model
summary: How to decide which speech model the engine runs, with the measured figures of each one, and how to set the main model, the language model and the language routes.
order: 50
---

The engine transcribes with the model you name. This guide helps you choose one from the figures of the study, shows the three variables involved and gives a ready configuration for four common cases.

If the terms *main model*, *language model* and *route* are new, read [Models](page:concepts/models) first.

The figures of the study were measured outside the service. [Check inside the engine](page:studies/engine-validation) gives the error, speed and memory of every model of the catalogue inside the engine.

## The three variables

All three are variables of the engine. In the Compose setup they go in `engine.env`; in Kubernetes, in the config map `transcription-service-engine-config`. The engine reads them when it starts, so a change needs a restart of the engine.

| Variable | Default | Meaning |
|---|---|---|
| `ENGINE_MODEL` | `cohere-transcribe-2.0-nano` | The main model: it transcribes every language not routed elsewhere |
| `ENGINE_LANGUAGE_MODEL` | The main model when it is Cohere Transcribe; `whisper-tiny` next to any other main model | The model that tells the language of each region |
| `ENGINE_LANGUAGE_ROUTES` | Empty | Languages sent to another model, as `language=model` pairs separated by commas |

A name that is not in the catalogue stops the engine at start-up with a message that lists the valid names.

## The figures to decide with

The table gives, for every model of the built-in catalogue, what the study measured. How to read it:

- **Word error rate** is the share of words written wrong, as the average of five languages (Spanish, Portuguese, French, Italian and English). It was measured on five-minute recordings of read speech with human transcripts. Lower is better.
- **Speed** is hours of audio transcribed per hour of clock, with one transcription on 8 threads in a container of 20 cores, without a graphics card. Higher is better.
- **Peak memory** is the highest memory the process used in that run.
- **Weights** and **per transcription** are the figures the engine plans its slots with, from its catalogue. They are not measurements of the study.

The machine was a workstation with an Intel Core i9-14900KF processor. Absolute speeds on other processors differ; the order between models is what carries over.

| `ENGINE_MODEL` | Languages | Word error rate | Speed | Peak memory | Weights | Per transcription |
|---|---|---|---|---|---|---|
| `cohere-transcribe-2.0-nano` | 14 | 3.38 % | 31.8× | 4.2 GB | 2048 MB | 1280 MB |
| `rumble-2-flash` | 45 | 4.07 % | 11.3× | 4.1 GB | 2560 MB | 1024 MB |
| `whisper-large-v3-turbo` | 99 | 4.41 % | 10.0× | 3.9 GB | 1792 MB | 768 MB |
| `whisper-large-v3` | 99 | 4.52 % | 5.6× | 7.7 GB | 4352 MB | 1280 MB |
| `parakeet-tdt-0.6b-v3` | 25 European | 4.67 % | 19.7× | 3.4 GB | 2816 MB | 640 MB |
| `whisper-medium` | 99 | 4.97 % | 10.4× | 4.5 GB | 1792 MB | 768 MB |
| `canary-1b-v2-int8` | 25 European | 5.10 % | 8.0× | 3.6 GB | 2304 MB | 768 MB |
| `parakeet-tdt-0.6b-v3-int8` | 25 European | 5.69 % | 27.7× | 2.6 GB | 2048 MB | 640 MB |
| `whisper-small` | 99 | 9.08 % | 13.9× | 1.4 GB | 896 MB | 512 MB |
| `whisper-base` | 99 | Not measured | Not measured | Not measured | 384 MB | 384 MB |
| `whisper-tiny` | 99 | Not measured | Not measured | Not measured | 192 MB | 256 MB |

Notes on the rows:

- The Cohere row is the run with batches of 4 regions sorted by length. With batches of 8, the size the engine plans by default, the study measured the same 3.38 % at 33.3× and 4.6 GB.
- The Whisper large-v3 turbo, large-v3 and medium rows are the runs with batches of 8 and beam 1, which is how the engine runs Whisper.
- The Whisper small row was measured one region at a time with beam 5. The study did not measure it the way the engine runs it.
- Whisper base and tiny were not measured as transcription models. Whisper tiny was measured as a language detector: see [Language identification](page:studies/language-identification).

The full results, by language and with every other metric, are in [Speech models](page:studies/speech-models). The exact repository and revision of each model are in the [Models reference](page:reference/models).

## How to decide

Go through these questions in order.

1. **Which languages must be transcribed?** A model that does not know a language cannot transcribe it. The full lists are in the [Models reference](page:reference/models). If every language is among the 14 of Cohere Transcribe, the default is the most accurate and the fastest of the catalogue.
2. **How much memory does the engine have?** The weights of every model picked, plus the memory per transcription times the number of slots, must fit in the budget (80 % of the memory of the container by default). A model that leaves room for one slot only wastes the cores.
3. **Do you need exact word times?** Every model times its words except `rumble-2-flash`, for which the engine estimates them.
4. **Is the audio noisy?** With noise added at 10 dB to Spanish read speech, the study measured 3.0 % of words wrong for Cohere Transcribe nano, 1.9 % for Whisper large-v3 turbo and 9.4 % for Parakeet with 32-bit weights.
5. **Among the models left, accuracy or speed?** Read both columns of the table.

## Four common cases

### Best quality in the 14 languages

Arabic, Chinese, Dutch, English, French, German, Greek, Italian, Japanese, Korean, Polish, Portuguese, Spanish and Vietnamese. This is the default; nothing needs to be set.

```bash
ENGINE_MODEL=cohere-transcribe-2.0-nano
```

Cohere Transcribe tells the languages itself, so no second model is loaded.

### Many languages

For languages outside those 14, the two widest models are Whisper large-v3 turbo, with 99 languages, and Rumble 2 Flash, with 45.

```bash
ENGINE_MODEL=whisper-large-v3-turbo
```

or

```bash
ENGINE_MODEL=rumble-2-flash
```

In the study Rumble 2 Flash made slightly fewer errors (4.07 % against 4.41 %) at a similar speed (11.3× against 10.0×), but it does not time its words. Prefer Whisper large-v3 turbo when subtitles must be exact in time, or when a language is only in its list.

In both cases the engine also loads Whisper tiny to tell the languages, about 0.5 GiB more.

### Little memory

```bash
ENGINE_MODEL=parakeet-tdt-0.6b-v3-int8
```

The int8 Parakeet used 2.6 GB at its peak in the study and was the second fastest model of the catalogue, at 27.7×, with 5.69 % of words wrong. It knows 25 European languages.

When the languages needed are outside those 25, `whisper-small` knows 99 and used 1.4 GB, at the price of 9.08 % of words wrong:

```bash
ENGINE_MODEL=whisper-small
```

With little memory, check the plan after starting: the engine may fit a single slot. See [Check what runs](#check-what-runs).

### A language the main model does not know

Keep a fast main model and send only the missing languages to a wider one. This example, from a main model with 25 European languages, adds Japanese and Chinese:

```bash
ENGINE_MODEL=parakeet-tdt-0.6b-v3-int8
ENGINE_LANGUAGE_ROUTES=ja=whisper-large-v3-turbo,zh=whisper-large-v3-turbo
```

The same with the default model, adding Russian and Ukrainian:

```bash
ENGINE_MODEL=cohere-transcribe-2.0-nano
ENGINE_LANGUAGE_MODEL=whisper-tiny
ENGINE_LANGUAGE_ROUTES=ru=whisper-large-v3-turbo,uk=whisper-large-v3-turbo
```

> [!IMPORTANT]
> The engine detects only the languages its language model knows. Cohere Transcribe knows its own 14, so with it as language model a routed language such as Russian is never detected: it is transcribed only when the request states it as its single language. Setting `ENGINE_LANGUAGE_MODEL=whisper-tiny` lets the engine detect the routed languages too. When `LANGUAGE_CANDIDATES` is set, add the routed languages to it as well.

Every model named takes memory. In the second example the engine holds three: 2048 MB, 192 MB and 1792 MB of weights. A routed model is loaded the first time a region in its language arrives.

## Check what runs

After the engine restarts, ask the service which languages it transcribes and with which model:

```bash
curl -H "authorization: Bearer svk_admin.…" https://transcription.example.org/v1/languages
```

```json
{
  "items": [
    { "language": "en", "model": "cohere-transcribe-2.0-nano" },
    { "language": "es", "model": "cohere-transcribe-2.0-nano" },
    { "language": "ru", "model": "whisper-large-v3-turbo" }
  ]
}
```

And what the engine planned with those models:

```bash
curl -H "authorization: Bearer svk_admin.…" https://transcription.example.org/v1/operations/engine
```

```json
{
  "device": "cpu",
  "cores": 16,
  "slots": 4,
  "slots_free": 4,
  "threads_per_slot": 4,
  "batch_size": 8,
  "memory_budget_bytes": 25769803776,
  "media_prepared": 0,
  "model": "cohere-transcribe-2.0-nano",
  "language_model": "whisper-tiny",
  "language_routes": { "ru": "whisper-large-v3-turbo", "uk": "whisper-large-v3-turbo" },
  "models": [
    { "name": "cohere-transcribe-2.0-nano", "languages": ["ar", "de", "el", "en", "es", "fr", "it", "ja", "ko", "nl", "pl", "pt", "vi", "zh"] },
    { "name": "whisper-tiny", "languages": [] },
    { "name": "whisper-large-v3-turbo", "languages": ["ru", "uk"] }
  ]
}
```

| Check | Where |
|---|---|
| The main model is the one you set | `model` |
| The language model is the one you expect | `language_model` |
| Each routed language goes to its model | `language_routes` and `models` |
| The engine has more than one slot | `slots` |

A model that only tells languages is listed with no languages of its own.

The first request needs `transcriptions:read`; the second needs `operations:read`.

## A model that is not in the table

Any Whisper model in the CTranslate2 format, any ONNX model the `onnx-asr` library runs and other models of the supported families can be added with a catalogue file. See [Add your own model](page:guides/add-your-own-model).
