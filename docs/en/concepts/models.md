---
title: Models
summary: What a speech model is, the families of models the engine runs, what int8 means, and the three roles a model can have, main model, language model and route.
order: 40
---

The engine does not contain one fixed way of turning speech into text. It loads one or several *speech models* and can be told which ones. This page explains what they are and how they fit together. For the figures of each model see the [Models reference](page:reference/models); to choose one see [Choose a model](page:guides/choose-a-model).

## What a speech model is

A *speech model* is a program that was trained on many hours of recorded speech and their text, and that writes the text of a piece of audio it is given. It has two parts that matter to an operator:

| Part | What it is |
|---|---|
| *Weights* | The numbers the training produced. They are files of hundreds of megabytes to a few gigabytes, downloaded once and loaded in memory |
| *Runtime* | The library that runs the weights on the processor |

Models differ in the languages they know, in how many words they get wrong, in how fast they work and in how much memory they need. No model is best in all four.

The engine downloads the weights from Hugging Face, a public store of models, when it starts, at an exact *revision* (the identifier of one fixed version of the files) written in its catalogue. It keeps them in `MODEL_DIR` (`/models` in the image). A folder that already holds that revision is used without touching the network, so an engine whose weights are already in place needs no access to Hugging Face.

## The families the engine runs

Each family is handled by an *adapter*, the part of the engine that knows how to load and call one kind of model.

| Family | Adapter | Runtime | Languages | Tells languages | Times words |
|---|---|---|---|---|---|
| Cohere Transcribe 2.0 nano | `cohere` | PyTorch, through the `transformers` library | 14 | Yes | Yes |
| Whisper (tiny, base, small, medium, large-v3, large-v3 turbo) | `whisper` | CTranslate2, through the `faster-whisper` library | 99 | Yes | Yes |
| NVIDIA Parakeet TDT 0.6B v3 and Canary 1B v2 | `onnx-asr` | ONNX Runtime, through the `onnx-asr` library | 25 European | No | Yes, built from the pieces of words the model times |
| Rumble 2 Flash | `prompted` | PyTorch, through the `transformers` library | 45 | No | No: the engine spreads the words of each region over it by their length |

Some notes on the table:

- PyTorch, CTranslate2 and ONNX Runtime are three libraries that run models on a processor. A model published for one cannot be loaded by another without converting it.
- A model that *tells languages* can be used to decide the language of each region. One that does not needs another model for that job.
- A model that *times words* says when each word starts and ends. The segments of the result are cut from those times. Rumble 2 Flash writes the text of a region without times, so the engine gives each word a share of the region in proportion to its length. The segments are still timed, but less exactly than with the other families.
- The `prompted` adapter is for models that are asked in words: it tells the model the language of the region by its English name.

The engine works without a graphics card. Every figure in this documentation was measured on processors only.

## What int8 means

The weights of a model are normally stored as 32-bit decimal numbers. *Quantisation* stores them with fewer bits; *int8* means 8-bit whole numbers. The files and the memory get smaller and the arithmetic faster, at the price of a small loss of accuracy that depends on the model.

| Where | What the engine does |
|---|---|
| Whisper models | Runs them in int8 by default (`compute_type`) |
| `parakeet-tdt-0.6b-v3-int8`, `canary-1b-v2-int8` | Are the int8 versions of those models |
| `parakeet-tdt-0.6b-v3` | Is the same Parakeet with 32-bit weights: slower and larger, with fewer errors |
| Cohere Transcribe, Rumble 2 Flash | Run with 32-bit weights |

For Parakeet the study measured both: 4.67 % of words wrong at 19.7 hours of audio per hour with 32-bit weights, against 5.69 % at 27.7 with int8. Both were measured without a graphics card, with one transcription on 8 threads, on five-minute recordings with human transcripts in five languages. See [Speech models](page:studies/speech-models).

## The three roles

### The main model

`ENGINE_MODEL` names the *main model*. It transcribes every language that is not sent to another model. The default is `cohere-transcribe-2.0-nano`.

### The language model

The *language model* tells the language of each region before it is transcribed (see [Languages and regions](page:concepts/languages-and-regions)). `ENGINE_LANGUAGE_MODEL` names it. When it is not set:

| Main model | Language model |
|---|---|
| Cohere Transcribe | The main model itself; nothing else is loaded |
| Any other (Whisper other than tiny, Parakeet, Canary, Rumble) | Whisper tiny, loaded next to the main model, about 0.5 GiB more |

Whisper tiny is used because, in the study, it told languages apart as well as the larger Whisper models in a fraction of their time. Cohere Transcribe is right more often on the short stretches of real lessons (see [Whole lessons](page:studies/language-identification#whole-lessons)), so next to Cohere Transcribe name Whisper tiny only when the time matters more.

### Language routes

A *route* sends one language to a model other than the main one. `ENGINE_LANGUAGE_ROUTES` lists them as `language=model` pairs:

```bash
ENGINE_MODEL=parakeet-tdt-0.6b-v3-int8
ENGINE_LANGUAGE_ROUTES=ja=whisper-large-v3-turbo,zh=whisper-large-v3-turbo
```

With this setting Parakeet transcribes its 25 European languages and Whisper large-v3 turbo transcribes Japanese and Chinese. Routes are how a fast model with few languages is completed with a slower one that knows more.

The languages the service transcribes are those of the main model plus the routed ones.

## What is loaded, and when

| Model | Loaded |
|---|---|
| Main model | At start-up; the engine is not ready until it is in memory |
| Language model | At start-up, when it is not the main model |
| Routed models | The first time a region in their language arrives. If their weights are not in `MODEL_DIR` yet, they are downloaded at that moment, and that first window takes longer |

Only the models named are downloaded and loaded. The memory of every one of them is taken out of the budget before the engine plans its slots, so adding a route or a larger model can lower the number of slots. See [Windows and capacity](page:concepts/windows-and-capacity#how-the-engine-plans-its-capacity).

## The catalogue

The list of models the engine knows is its *catalogue*. The engine ships with one, built in. A file named by `MODELS_FILE` replaces it with your own list, for a model that is not built in or for other memory figures. See [Add your own model](page:guides/add-your-own-model).

## Seeing what an engine runs

| Call | Shows |
|---|---|
| `GET /v1/languages` | Every language the service transcribes, with the model of each |
| `GET /v1/operations/engine` | The main model, the language model, the routes and every model loaded |

## A model for tests

`ENGINE_MODEL=fake` runs a model without weights that writes one made-up word per second of speech. It exists to test the service without downloading anything; it does not transcribe.
