---
title: Add your own model
summary: How to run a model that is not in the built-in catalogue, with a catalogue file explained field by field and an example for each family of models.
order: 60
---

The engine ships with a built-in catalogue of models. To run a model that is not in it, you write a *catalogue file*: a JSON file that lists the models the engine may use. This guide explains every field.

## What can be added

A model can be added when one of the adapters of the engine can run it. An *adapter* is the part of the engine that knows how to load and call one kind of model.

| Adapter | Runs | Tells languages | Times words |
|---|---|---|---|
| `whisper` | Any Whisper model converted to the CTranslate2 format that the `faster-whisper` library reads, including the distilled ones | Yes | Yes |
| `onnx-asr` | The ONNX models the `onnx-asr` library runs, such as NVIDIA Parakeet and Canary | No | Yes, built from the pieces of words the model times |
| `cohere` | The Cohere Transcribe models, with PyTorch | Yes | Yes |
| `prompted` | Models that are asked in words and told the language by its English name, such as Rumble 2 Flash, with PyTorch | No | No, the engine estimates them |

A model of another kind needs a new adapter in the code of the engine, which is outside this guide.

The weights must be in a repository of Hugging Face, the public store of models, or already placed in the folder of the model (see [Without access to Hugging Face](#without-access-to-hugging-face)).

## The catalogue file

`MODELS_FILE` names the file. When it is set, the file **replaces** the built-in catalogue: the engine then knows only the models the file lists. To keep using a built-in model, such as `whisper-tiny` to tell the languages, copy its entry into the file. The built-in entries are in the [Models reference](page:reference/models).

A complete file with one model:

```json
{
  "default": "my-whisper",
  "identifier": "my-whisper",
  "models": [
    {
      "name": "my-whisper",
      "adapter": "whisper",
      "repository": "Systran/faster-distil-whisper-large-v3",
      "revision": "c3058b475261292e24a5412e3a7a1a3bfbcb4cc6",
      "languages": ["en"],
      "compute_type": "int8",
      "beam_size": 1,
      "memory_mb": 1800,
      "slot_memory_mb": 768
    }
  ],
  "routing": {}
}
```

### Fields of the file

| Field | Required | Meaning |
|---|---|---|
| `models` | Yes | The list of models |
| `default` | No | Name of the main model. When left out, the first model of the list. `ENGINE_MODEL` replaces it |
| `identifier` | No | Name of the model that tells the languages. `ENGINE_LANGUAGE_MODEL` replaces it. When neither is set, the engine works it out: see [The language model](#the-language-model) |
| `routing` | No | Languages sent to a model other than the main one, as an object `{"language": "model name"}`. `ENGINE_LANGUAGE_ROUTES` replaces it |

What is set in the environment always wins over what the file says.

### Fields of every model

| Field | Required | Meaning |
|---|---|---|
| `name` | Yes | The name used in `ENGINE_MODEL`, in the routes and in the answers of the API. Also the name of the folder of its weights |
| `adapter` | Yes | `whisper`, `onnx-asr`, `cohere` or `prompted` |
| `repository` | Yes | Repository of the weights on Hugging Face, as `owner/name` |
| `revision` | Yes | The exact revision to download: the full commit identifier of the repository, not a branch name |
| `languages` | Yes | The language codes the model transcribes, in lower case |
| `memory_mb` | No | Memory the weights take once loaded, in mebibytes. Default 2048 |
| `slot_memory_mb` | No | Memory each simultaneous transcription takes at its peak, with batches of 8, in mebibytes. Default 768 |
| `analysis_memory_mb` | No | Memory an analysis lane takes when this model identifies the languages, in mebibytes. Default: `slot_memory_mb` |
| `transcript_modes` | No | The transcript styles the model writes, among `verbatim` and `clean`; `verbatim` always among them. Only the `cohere` adapter can ask for `clean`, and only Cohere Transcribe 2.0 has it: the engine stops at start-up when another adapter declares it. Default `["verbatim"]` |
| `clip_seconds` | No | The longest piece of speech the model hears in one clip, in seconds, at least 1: the most a request may set `region_max_seconds` to. For Cohere Transcribe it is `max_audio_clip_s` in the `processor_config.json` of the model (35 for 2.0); Whisper hears 30. Default 30 |

A request that asks for a style or a length a model of its languages cannot do is refused with `option_unsupported`; the engine never transcribes it with other options.

Pin the revision to a commit so that every deployment runs exactly the same weights, and so that a change in the repository cannot change your results without you knowing.

List in `languages` only the languages you want the model to be used for. The engine trusts this list: it sends the model every region whose language the list contains.

### Fields of the `whisper` adapter

| Field | Default | Meaning |
|---|---|---|
| `compute_type` | `int8` | Precision of the weights in memory: `int8`, `int8_float32` or `float32`. Smaller is faster and lighter |
| `beam_size` | `1` | How many candidate texts the model keeps while it writes. 1 keeps one. In the study, the Whisper runs with a beam of 5 skipped whole sentences and made more errors than the runs with a beam of 1 |

### Fields of the `onnx-asr` adapter

| Field | Required | Meaning |
|---|---|---|
| `model` | Yes | The name of the model for the `onnx-asr` library, for example `nemo-parakeet-tdt-0.6b-v3` or `nemo-canary-1b-v2` |
| `quantization` | No | `int8` to use the 8-bit files of the repository. Left out, the full-precision files |
| `takes_language` | No | `true` when the model must be told the language of the audio, as Canary. Default `false` |

### Fields of the `prompted` adapter

| Field | Required | Meaning |
|---|---|---|
| `names` | No | An object from language code to the English name told to the model, for codes the engine has no name for: `{"gl": "Galician"}` |

The engine has built-in names for the 45 languages of Rumble 2 Flash. A code without a name is told to the model as the code itself.

## The memory figures

The engine plans how many transcriptions it runs at once from `memory_mb` and `slot_memory_mb` (see [Windows and capacity](page:concepts/windows-and-capacity#how-the-engine-plans-its-capacity)). Figures that are too low let the engine plan more slots than fit, and the container can then run out of memory. Figures that are too high waste the machine.

The entries of the built-in catalogue are a reference: start from the figures of a model of the same family and a similar size. To check them, fix the number of slots with `ENGINE_SLOTS`, first to 1 and then to a higher number, and watch the memory of the container while it transcribes several media at once.

## The language model

A medium may hold several languages, so one model must tell the language of each region. When neither `identifier` nor `ENGINE_LANGUAGE_MODEL` names it, the engine decides:

| Catalogue and main model | Language model |
|---|---|
| The main model uses the `cohere` adapter | The main model |
| The catalogue has a model named `whisper-tiny` and the main model uses another adapter | `whisper-tiny` |
| The main model uses the `whisper` adapter and the catalogue has no `whisper-tiny` | The main model |
| The main model uses `onnx-asr` or `prompted` and the catalogue has no `whisper-tiny` | None can be worked out: the engine stops at start-up and asks for one |

A model with the `onnx-asr` or `prompted` adapter cannot be the language model.

The engine detects only languages that the language model lists in its own `languages`. Give that entry every language you want detected.

## Examples

### A distilled Whisper for English

The file shown above. Run it with:

```bash
MODELS_FILE=/config/models.json
```

Because the file names `default` and `identifier`, no other variable is needed.

### An ONNX model with Whisper tiny to tell the languages

```json
{
  "default": "my-parakeet",
  "models": [
    {
      "name": "my-parakeet",
      "adapter": "onnx-asr",
      "model": "nemo-parakeet-tdt-0.6b-v3",
      "quantization": "int8",
      "repository": "istupakov/parakeet-tdt-0.6b-v3-onnx",
      "revision": "8f23f0c03c8761650bdb5b40aaf3e40d2c15f1ce",
      "languages": ["de", "en", "es", "fr", "it", "pt"],
      "memory_mb": 2048,
      "slot_memory_mb": 640
    },
    {
      "name": "whisper-tiny",
      "adapter": "whisper",
      "repository": "Systran/faster-whisper-tiny",
      "revision": "d90ca5fe260221311c53c58e660288d3deb8d356",
      "languages": ["de", "en", "es", "fr", "it", "pt"],
      "compute_type": "int8",
      "beam_size": 1,
      "memory_mb": 192,
      "slot_memory_mb": 256
    }
  ]
}
```

The first model does not tell languages, so the engine uses `whisper-tiny`, which it finds in the file.

### A built-in model plus your own, with a route

```json
{
  "default": "cohere-transcribe-2.0-nano",
  "identifier": "whisper-tiny",
  "models": [
    {
      "name": "cohere-transcribe-2.0-nano",
      "adapter": "cohere",
      "repository": "CohereLabs/cohere-transcribe-2.0-nano",
      "revision": "5c711e69110b7a9759876fe2e1ad4d831ab7bdc8",
      "languages": ["ar", "de", "el", "en", "es", "fr", "it", "ja", "ko", "nl", "pl", "pt", "vi", "zh"],
      "memory_mb": 2048,
      "slot_memory_mb": 768
    },
    {
      "name": "whisper-tiny",
      "adapter": "whisper",
      "repository": "Systran/faster-whisper-tiny",
      "revision": "d90ca5fe260221311c53c58e660288d3deb8d356",
      "languages": ["ar", "de", "el", "en", "es", "fr", "it", "ja", "ko", "nl", "pl", "pt", "ru", "vi", "zh"],
      "memory_mb": 192,
      "slot_memory_mb": 256
    },
    {
      "name": "rumble-2-flash",
      "adapter": "prompted",
      "repository": "Reson8/Rumble-2-Flash",
      "revision": "95bd5f9133a2398e5e48a98c089fe48e122bde97",
      "languages": ["ru"],
      "memory_mb": 2560,
      "slot_memory_mb": 1024
    }
  ],
  "routing": { "ru": "rumble-2-flash" }
}
```

Here Cohere Transcribe is the main model, Russian goes to Rumble 2 Flash, and Whisper tiny tells the fifteen languages apart.

## Give the file to the engine

The file must be readable inside the container of the engine.

In the Compose setup, one way is to put it in the `secrets` folder, which the engine container already mounts read-only, and name it in `engine.env`:

```bash
MODELS_FILE=/run/secrets/transcription-service/models.json
```

In Kubernetes, put it in a config map, mount it in the engine deployment and set `MODELS_FILE` to its path in the config map `transcription-service-engine-config`.

Restart the engine. It downloads the weights of the main model and of the language model into `MODEL_DIR/<name>` and reports ready when both are loaded.

## Check

| Check | How |
|---|---|
| The engine started | Its log shows the plan and one line `model <name> loaded` per model |
| The file was understood | An unknown adapter, an unknown model name or a language model that cannot tell languages stops the engine at start-up with a message that says what is wrong |
| The languages are the ones expected | `GET /v1/languages` |
| The models and the plan | `GET /v1/operations/engine` |
| The text is good | Transcribe media you know, in each language |

## Without access to Hugging Face

The engine keeps the weights of each model in `MODEL_DIR/<name>`, with a file named `.revision` that holds the revision. When that file holds the revision of the catalogue, the folder is used as it is and the network is not touched.

To run in a closed network, start the engine once where it has access, with the same catalogue, and copy the content of `MODEL_DIR` to the volume of the closed deployment.

## Licences

Each model is published under its own licence. Read the licence of a model in its repository before using it.
