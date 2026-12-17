---
title: Models
summary: One entry for each model of the built-in catalogue of the engine, with its name, publisher, repository and exact revision, runtime, languages, memory figures and the figures the study measured.
order: 50
---

This page describes every model the engine knows without a catalogue file. The name in each heading is the value to give to `ENGINE_MODEL`, `ENGINE_LANGUAGE_MODEL` or a route of `ENGINE_LANGUAGE_ROUTES`. To choose among them see [Choose a model](page:guides/choose-a-model); for a model that is not here see [Add your own model](page:guides/add-your-own-model).

## How to read an entry

| Row | Meaning |
|---|---|
| Publisher | Who published the model |
| Repository and revision | Where the engine downloads the weights from, on Hugging Face, and the exact revision it pins |
| Adapter and runtime | The part of the engine that runs the model and the library under it |
| Weights memory | `memory_mb` of the catalogue: memory the weights take once loaded. A planning figure of the engine, not a measurement of the study |
| Memory per transcription | `slot_memory_mb` of the catalogue: memory each simultaneous transcription takes at its peak. Also a planning figure; the one of Cohere Transcribe was measured in the engine ([Efficiency of the engine](page:studies/engine-efficiency)) |
| Tells languages | Whether the model can be the language model |
| Times words | Whether the model gives the start and end of each word |
| Transcript styles | `transcript_modes` of the catalogue: `verbatim`, and `clean` for Cohere Transcribe 2.0 only |
| Longest piece | `clip_seconds` of the catalogue: the most a request may set `region_max_seconds` to. 35 s for Cohere Transcribe 2.0 (`max_audio_clip_s` of its feature extractor), 30 s for Whisper (its clip). Parakeet, Canary and Rumble are given 30 s, the longest piece the engine was measured with, not a limit of their own |
| Measured | What the study measured for this model |

The measured figures come from one study, with these conditions:

- **Machine**: a workstation with an Intel Core i9-14900KF processor, no graphics card; the model ran in a container limited to 20 cores and 8 GB.
- **Word error rate**: the share of words written wrong against a human transcript, as the average of Spanish, Portuguese, French, Italian and English, on five-minute recordings of read speech. The interval is the 95 % confidence interval.
- **Speed**: hours of audio transcribed per hour of clock, written `×`, with one transcription on 8 threads.
- **Peak memory**: the highest resident memory of the process in that run, sampled every 0.2 seconds.

Each model is published under its own licence. Read it in the repository of the model before using it.

## Summary

| Name | Languages | Tells languages | Times words | Weights memory | Memory per transcription | Word error rate | Speed |
|---|---|---|---|---|---|---|---|
| `cohere-transcribe-2.0-nano` | 14 | Yes | Yes | 2048 MB | 1280 MB | 3.38 % | 31.8× |
| `rumble-2-flash` | 45 | No | No | 2560 MB | 1024 MB | 4.07 % | 11.3× |
| `whisper-large-v3-turbo` | 99 | Yes | Yes | 1792 MB | 768 MB | 4.41 % | 10.0× |
| `whisper-large-v3` | 99 | Yes | Yes | 4352 MB | 1280 MB | 4.52 % | 5.6× |
| `whisper-medium` | 99 | Yes | Yes | 1792 MB | 768 MB | 4.97 % | 10.4× |
| `whisper-small` | 99 | Yes | Yes | 896 MB | 512 MB | 9.08 % | 13.9× |
| `whisper-base` | 99 | Yes | Yes | 384 MB | 384 MB | Not measured | Not measured |
| `whisper-tiny` | 99 | Yes | Yes | 192 MB | 256 MB | Not measured | Not measured |
| `parakeet-tdt-0.6b-v3` | 25 | No | Yes | 2816 MB | 640 MB | 4.67 % | 19.7× |
| `parakeet-tdt-0.6b-v3-int8` | 25 | No | Yes | 2048 MB | 640 MB | 5.69 % | 27.7× |
| `canary-1b-v2-int8` | 25 | No | Yes | 2304 MB | 768 MB | 5.10 % | 8.0× |

## Language lists

Three of the families share a list. The codes are those the catalogue writes and the API uses.

### The 14 languages of Cohere Transcribe

`ar` Arabic, `de` German, `el` Greek, `en` English, `es` Spanish, `fr` French, `it` Italian, `ja` Japanese, `ko` Korean, `nl` Dutch, `pl` Polish, `pt` Portuguese, `vi` Vietnamese, `zh` Chinese.

### The 99 languages of Whisper

```text
af am ar as az ba be bg bn bo br bs ca cs cy da de el en es et eu fa fi fo fr gl gu ha haw he hi hr ht hu hy id is it
ja jw ka kk km kn ko la lb ln lo lt lv mg mi mk ml mn mr ms mt my ne nl nn no oc pa pl ps pt ro ru sa sd si sk sl sn so
sq sr su sv sw ta te tg th tk tl tr tt uk ur uz vi yi yo zh
```

### The 25 European languages of Parakeet and Canary

```text
bg cs da de el en es et fi fr hr hu it lt lv mt nl pl pt ro ru sk sl sv uk
```

### The 45 languages of Rumble 2 Flash

`af` Afrikaans, `ar` Arabic, `bn` Bengali, `bs` Bosnian, `ca` Catalan, `ceb` Cebuano, `cs` Czech, `da` Danish, `de` German, `el` Greek, `en` English, `es` Spanish, `eu` Basque, `fa` Persian, `fi` Finnish, `fil` Filipino, `fr` French, `hi` Hindi, `hr` Croatian, `hu` Hungarian, `id` Indonesian, `is` Icelandic, `it` Italian, `ja` Japanese, `ko` Korean, `lt` Lithuanian, `lv` Latvian, `mk` Macedonian, `ms` Malay, `mt` Maltese, `nb` Norwegian, `nl` Dutch, `pl` Polish, `pt` Portuguese, `ro` Romanian, `ru` Russian, `sq` Albanian, `sr` Serbian, `sv` Swedish, `th` Thai, `tr` Turkish, `uk` Ukrainian, `vi` Vietnamese, `yue` Cantonese, `zh` Chinese.

## Cohere Transcribe

### `cohere-transcribe-2.0-nano`

The default model. A speech model of 456 million parameters that transcribes, tells the language and times each word.

| | |
|---|---|
| Model | Cohere Transcribe 2.0 nano |
| Publisher | Cohere (repository of Cohere Labs) |
| Licence | Apache 2.0 |
| Repository | `CohereLabs/cohere-transcribe-2.0-nano` |
| Revision | `5c711e69110b7a9759876fe2e1ad4d831ab7bdc8` |
| Adapter and runtime | `cohere`; PyTorch through `transformers`, 32-bit weights |
| Languages | The 14 languages of Cohere Transcribe |
| Weights memory | 2048 MB |
| Memory per transcription | 1280 MB, measured in the engine with batches of 8 |
| Memory of an analysis lane | 768 MB (`analysis_memory_mb`) |
| Tells languages | Yes, from the language marks of the model itself |
| Times words | Yes |

| Measured | Value |
|---|---|
| Word error rate | 3.38 % (interval 2.6 % to 4.4 %) |
| Speed, batches of 4 sorted by length | 31.8× |
| Speed, batches of 8 sorted by length | 33.3× |
| Peak memory, batches of 4 | 4.2 GB |
| Peak memory, batches of 8 | 4.6 GB |
| Whole sentences skipped | 0 of 125 |
| Punctuation and capitals, F1 | 77.8 % and 88.1 % |
| Word error rate with noise, music and other voices at 10 dB (Spanish) | 3.0 %, 2.3 % and 4.4 %; 3.0 % clean |
| Ten recordings at once in a queue, 3 transcriptions × 6 threads, batches of 4 | 38.8× with 5.0 GB |

## Whisper

The Whisper models were published by OpenAI. The engine runs them converted to the CTranslate2 format, from the repositories named in each entry, through the `faster-whisper` library, with 8-bit weights (`compute_type` `int8`), a beam of 1 and regions decoded in batches. All of them know the 99 languages of Whisper, tell languages and time words.

The study measured the Whisper models in several settings. The figures below are those of the setting closest to how the engine runs each model; [Speech models](page:studies/speech-models) has all of them.

### `whisper-tiny`

The smallest Whisper. The engine loads it by default to tell the languages next to any main model other than Cohere Transcribe.

| | |
|---|---|
| Repository | `Systran/faster-whisper-tiny` |
| Revision | `d90ca5fe260221311c53c58e660288d3deb8d356` |
| Weights memory | 192 MB |
| Memory per transcription | 256 MB |

| Measured | Value |
|---|---|
| As a transcription model | Not measured |
| As a language detector, clips of 3, 10 and 30 seconds, 20 clips per language | 98.0 %, 100.0 % and 100.0 % correct |
| Time to tell the language of a 30-second clip, 8 threads | 202 ms |
| Memory as a language detector | 0.8 GB |

### `whisper-base`

| | |
|---|---|
| Repository | `Systran/faster-whisper-base` |
| Revision | `ebe41f70d5b6dfa9166e2c581c45c9c0cfc57b66` |
| Weights memory | 384 MB |
| Memory per transcription | 384 MB |

| Measured | Value |
|---|---|
| As a transcription model | Not measured |
| As a language detector, clips of 3, 10 and 30 seconds | 98.0 %, 100.0 % and 100.0 % correct |
| Time to tell the language of a 30-second clip, 8 threads | 308 ms |

### `whisper-small`

| | |
|---|---|
| Repository | `Systran/faster-whisper-small` |
| Revision | `536b0662742c02347bc0e980a01041f333bce120` |
| Weights memory | 896 MB |
| Memory per transcription | 512 MB |

| Measured | Value |
|---|---|
| Word error rate, one region at a time, beam 5 | 9.08 % |
| Speed | 13.9× |
| Peak memory | 1.4 GB |
| As a language detector, clips of 3, 10 and 30 seconds | 99.0 %, 100.0 % and 100.0 % correct |

The study did not measure this model in batches with a beam of 1, which is how the engine runs it.

### `whisper-medium`

| | |
|---|---|
| Repository | `Systran/faster-whisper-medium` |
| Revision | `08e178d48790749d25932bbc082711ddcfdfbc4f` |
| Weights memory | 1792 MB |
| Memory per transcription | 768 MB |

| Measured | Value |
|---|---|
| Word error rate, batches of 8, beam 1 | 4.97 % (interval 4.1 % to 6.4 %) |
| Speed | 10.4× |
| Peak memory | 4.5 GB |
| Whole sentences skipped | 0 of 125 |

### `whisper-large-v3`

| | |
|---|---|
| Repository | `Systran/faster-whisper-large-v3` |
| Revision | `edaa852ec7e145841d8ffdb056a99866b5f0a478` |
| Weights memory | 4352 MB |
| Memory per transcription | 1280 MB |

| Measured | Value |
|---|---|
| Word error rate, batches of 8, beam 1 | 4.52 % |
| Speed | 5.6× |
| Peak memory | 7.7 GB |
| Whole sentences skipped | 0 of 125 |

### `whisper-large-v3-turbo`

| | |
|---|---|
| Repository | `mobiuslabsgmbh/faster-whisper-large-v3-turbo` |
| Revision | `0a363e9161cbc7ed1431c9597a8ceaf0c4f78fcf` |
| Weights memory | 1792 MB |
| Memory per transcription | 768 MB |

| Measured | Value |
|---|---|
| Word error rate, batches of 8, beam 1 | 4.41 % |
| Speed | 10.0× |
| Peak memory, batches of 8 | 3.9 GB |
| Peak memory, batches of 4 | 2.9 GB, at the same word error rate and speed |
| Whole sentences skipped | 0 of 125 |
| Word error rate with noise, music and other voices at 10 dB (Spanish) | 1.9 %, 1.8 % and 1.8 %; 2.1 % clean |
| Subtitle start against the reference | 110 ms median, the closest of the study without correction |

## Parakeet and Canary

Two models published by NVIDIA. The engine runs their ONNX exports, from the repositories named in each entry, through the `onnx-asr` library on ONNX Runtime. Both know the 25 European languages, time the pieces of words they write, from which the engine builds the words, and do not tell languages: the engine loads Whisper tiny for that.

### `parakeet-tdt-0.6b-v3`

Parakeet TDT 0.6B v3 with 32-bit weights. It writes whatever language it hears among those it knows, without being told which.

| | |
|---|---|
| Repository | `istupakov/parakeet-tdt-0.6b-v3-onnx` |
| Revision | `8f23f0c03c8761650bdb5b40aaf3e40d2c15f1ce` |
| Name for `onnx-asr` | `nemo-parakeet-tdt-0.6b-v3` |
| Weights memory | 2816 MB |
| Memory per transcription | 640 MB |

| Measured | Value |
|---|---|
| Word error rate | 4.67 % (interval 3.7 % to 6.1 %) |
| Speed | 19.7× |
| Peak memory | 3.4 GB |
| Whole sentences skipped | 0 of 125 |
| Word error rate with noise, music and other voices at 10 dB (Spanish) | 9.4 %, 6.8 % and 4.8 %; 3.3 % clean |

### `parakeet-tdt-0.6b-v3-int8`

The same model with 8-bit weights: smaller and faster, with more errors.

| | |
|---|---|
| Repository | `istupakov/parakeet-tdt-0.6b-v3-onnx` |
| Revision | `8f23f0c03c8761650bdb5b40aaf3e40d2c15f1ce` |
| Name for `onnx-asr` | `nemo-parakeet-tdt-0.6b-v3`, with `quantization` `int8` |
| Weights memory | 2048 MB |
| Memory per transcription | 640 MB |

| Measured | Value |
|---|---|
| Word error rate | 5.69 % (interval 4.7 % to 7.2 %) |
| Speed | 27.7× |
| Peak memory | 2.6 GB |
| Whole sentences skipped | 0 of 125 |

### `canary-1b-v2-int8`

Canary 1B v2 with 8-bit weights. It must be told the language of the audio, which the engine does.

| | |
|---|---|
| Repository | `istupakov/canary-1b-v2-onnx` |
| Revision | `5ebc1520cef7b6b318b3526ad17adbfe00bc1bfc` |
| Name for `onnx-asr` | `nemo-canary-1b-v2`, with `quantization` `int8` and `takes_language` |
| Weights memory | 2304 MB |
| Memory per transcription | 768 MB |

| Measured | Value |
|---|---|
| Word error rate | 5.10 % |
| Speed | 8.0× |
| Peak memory | 3.6 GB |
| Whole sentences skipped | 0 of 125 |

## Rumble

### `rumble-2-flash`

Rumble 2 Flash, a model of 509 million parameters that is asked in words: the engine tells it the language of each region by its English name and it answers with the text.

| | |
|---|---|
| Publisher | Reson8 |
| Licence | Apache 2.0 |
| Repository | `Reson8/Rumble-2-Flash` |
| Revision | `95bd5f9133a2398e5e48a98c089fe48e122bde97` |
| Adapter and runtime | `prompted`; PyTorch through `transformers`, 32-bit weights |
| Languages | The 45 languages of Rumble 2 Flash |
| Weights memory | 2560 MB |
| Memory per transcription | 1024 MB |
| Tells languages | No. The engine loads Whisper tiny for that |
| Times words | No. The engine spreads the words of each region over it by their length |

| Measured | Value |
|---|---|
| Word error rate | 4.07 % |
| Speed | 11.3× |
| Peak memory | 4.1 GB |
| Whole sentences skipped | 0 of 125 |

## Not a model: `fake`

`ENGINE_MODEL=fake` runs a stand-in without weights that claims English, Spanish, French, Portuguese and Italian and writes one made-up word per second. It exists for tests of the service; it does not transcribe.

## Models of the study that are not in the catalogue

The study also measured models that the engine does not ship. [Recommended configuration](page:studies/recommended-configuration) lists each one with the reason.
