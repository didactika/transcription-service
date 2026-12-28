---
title: Speech models
summary: Every speech model, runtime and setting the study measured, with its errors per language, skipped sentences, punctuation, behaviour with noise, subtitle timing, speed and memory, and the models that were stopped or left out.
order: 20
---

This page holds the results of the comparison between speech models: 39 combinations of model, runtime and settings, of twelve models. It gives every figure the study measured for each one, and names the models that were not measured with the reason.

The conditions are those of the [Overview of the study](page:studies/overview). In short: a workstation with an Intel Core i9-14900KF processor and no graphics card; each model alone in a container of 20 cores and 8 GB; one transcription on 8 threads; each model told the true language of the recording.

<img src="asset:study-speech-models-en.svg" alt="Word error rate, speed and peak memory of each speech model in its best measured setting" width="1082" height="424" />

*Each model in its best measured setting, on five minutes of read speech in each of five languages. The first row is the default of the service; the last, the setup in use before the study.*

## How to read the rows

Each row of the tables is one model run by one *runtime* (the library that executes the model) with some settings. The settings are named as follows.

| In the row | Meaning |
|---|---|
| PyTorch, `faster-whisper`, ONNX, OpenVINO, `whisper.cpp`, Rust + libtorch, llama.cpp | The runtime |
| fp32, float32 | Weights stored as 32-bit decimal numbers |
| bf16 | Weights stored in a 16-bit format |
| int8, q8, q5_0, q4 | Weights stored with 8, 5 or 4 bits. Smaller and usually faster, with some loss of accuracy |
| GGUF | The file format of llama.cpp |
| voice segments | The audio is cut into stretches of speech of at most 28 seconds by a *voice detector*, a small program that marks where someone speaks. The service calls these stretches regions |
| batches of N | N pieces of audio are given to the model together |
| sorted by length | The pieces are ordered by their length before they are put in batches |
| no batches, sequential | One piece at a time |
| beam 1 | The model keeps only the most likely text at each step. A Whisper row that does not say `beam 1` used a beam of 5 |
| no previous text | Whisper is not given the text it has just written as context for the next piece |
| no voice detector | The whole audio is given to the model, silences included |
| fixed 30 s pieces | The audio is cut every 30 seconds, wherever that falls |
| own segmentation, 5-minute windows | Two ways of cutting the audio in the Rust runtime: by the runtime itself, or in windows of five minutes |
| (reference setup) | The configuration in use before the study |

A Whisper row that names neither batches nor `sequential` ran one piece at a time.

## The models and the probe

Each model first transcribed a two-minute excerpt of a real recording. Those slower than 1.5 times real time stopped there.

| Model | Runtime and settings | Parameters (millions) | Result of the probe |
|---|---|---|---|
| Cohere Transcribe 2.0 nano | PyTorch fp32, batches of 4 | 456 | passed |
| Cohere Transcribe 2.0 nano | PyTorch fp32, no batches | 456 | passed |
| Cohere Transcribe 2.0 nano | PyTorch fp32, batches of 8 | 456 | passed |
| Cohere Transcribe 2.0 nano | PyTorch fp32, batches of 8 sorted by length | 456 | passed |
| Cohere Transcribe 2.0 nano | Rust + libtorch, voice segments | 456 | passed |
| Cohere Transcribe 2.0 nano | PyTorch fp32, batches of 4 sorted by length | 456 | passed |
| Cohere Transcribe 2.0 nano | PyTorch fp32, fixed 30 s pieces, no voice detector | 456 | passed |
| Cohere Transcribe 2.0 nano | llama.cpp GGUF q4 + encoder q8 | 456 | passed |
| Cohere Transcribe 2.0 nano | llama.cpp GGUF q8 | 456 | passed |
| Cohere Transcribe 2.0 nano | Rust + libtorch, 5-minute windows | 456 | passed |
| Cohere Transcribe 2.0 nano | llama.cpp GGUF bf16 | 456 | passed |
| Cohere Transcribe 2.0 nano | Rust + libtorch, own segmentation | 456 | passed |
| Rumble 2 Flash | PyTorch fp32 | 509 | passed |
| Whisper large-v3-turbo | faster-whisper float32, batches of 8, beam 1 | 809 | passed |
| Whisper large-v3-turbo | faster-whisper int8, sequential, beam 1, no previous text | 809 | passed |
| Whisper large-v3-turbo | faster-whisper int8, batches of 16, beam 1 | 809 | passed |
| Whisper large-v3-turbo | faster-whisper int8, batches of 4, beam 1 | 809 | passed |
| Whisper large-v3-turbo | faster-whisper int8, batches of 8, beam 1 | 809 | passed |
| Whisper large-v3 | faster-whisper int8, batches of 8, beam 1 | 1550 | passed |
| Parakeet-TDT 0.6B v3 | ONNX fp32 | 600 | passed |
| Whisper large-v3-turbo | faster-whisper int8, sequential, beam 1 | 809 | passed |
| Whisper large-v3-turbo | OpenVINO int8 | 809 | passed |
| Whisper medium | faster-whisper int8, batches of 8, beam 1 | 769 | passed |
| Canary 1B v2 | ONNX int8 | 978 | passed |
| Whisper large-v3 | faster-whisper int8, batches of 4 | 1550 | passed |
| Qwen3-ASR 0.6B | PyTorch fp32 | 938 | passed |
| Parakeet-TDT 0.6B v3 | ONNX int8 | 600 | passed |
| Whisper large-v3-turbo | faster-whisper int8 | 809 | passed |
| Whisper large-v3-turbo | faster-whisper int8, sequential, beam 1, no voice detector | 809 | passed |
| Whisper large-v3-turbo | faster-whisper int8, batches of 16 | 809 | passed |
| Whisper large-v3-turbo | faster-whisper int8, batches of 8 | 809 | passed |
| Whisper medium | faster-whisper int8, batches of 8 | 769 | passed |
| Whisper medium | faster-whisper int8, beam 1 | 769 | passed |
| Whisper medium | faster-whisper int8 (reference setup) | 769 | passed |
| Whisper small | faster-whisper int8 | 244 | passed |
| Whisper large-v3-turbo | whisper.cpp q5_0 | 809 | passed |
| Cohere Transcribe 2.0 (2B) | PyTorch bf16 | 2000 | stopped: 0.88× real time |
| Granite Speech 5.0 2B | PyTorch bf16 (no official Italian) | 2313 | stopped: 0.3× real time |
| Qwen3-ASR 1.7B | PyTorch bf16 | 2038 | stopped: 0.98× real time |

## Words written wrong

The *word error rate* (WER) is the share of words substituted, deleted or inserted against a transcript written by a person. It was measured on five-minute recordings of read speech, one per language, and the mean is the average of the five languages. The *95 % interval* is the confidence interval of that mean. The *character error rate* (CER) is the same count on characters.

| Model and settings | WER (mean) | 95 % interval | Spanish | Portuguese | French | Italian | English | CER |
|---|---|---|---|---|---|---|---|---|
| Cohere Transcribe 2.0 nano · PyTorch fp32, batches of 4 | 3.38 % | 2.6 % – 4.4 % | 2.4 % | 3.0 % | 3.3 % | 1.8 % | 6.5 % | 1.51 % |
| Cohere Transcribe 2.0 nano · PyTorch fp32, no batches | 3.38 % | 2.6 % – 4.4 % | 2.4 % | 3.0 % | 3.3 % | 1.8 % | 6.5 % | 1.51 % |
| Cohere Transcribe 2.0 nano · PyTorch fp32, batches of 8 | 3.38 % | 2.6 % – 4.4 % | 2.4 % | 3.0 % | 3.3 % | 1.8 % | 6.5 % | 1.51 % |
| Cohere Transcribe 2.0 nano · PyTorch fp32, batches of 8 sorted by length | 3.38 % | 2.6 % – 4.4 % | 2.4 % | 3.0 % | 3.3 % | 1.8 % | 6.5 % | 1.51 % |
| Cohere Transcribe 2.0 nano · Rust + libtorch, voice segments | 3.38 % | 2.6 % – 4.4 % | 2.4 % | 3.0 % | 3.3 % | 1.8 % | 6.5 % | 1.51 % |
| Cohere Transcribe 2.0 nano · PyTorch fp32, batches of 4 sorted by length | 3.38 % | 2.6 % – 4.4 % | 2.4 % | 3.0 % | 3.3 % | 1.8 % | 6.5 % | 1.51 % |
| Cohere Transcribe 2.0 nano · PyTorch fp32, fixed 30 s pieces, no voice detector | 3.45 % | 2.7 % – 4.4 % | 3.0 % | 3.0 % | 3.7 % | 2.0 % | 5.6 % | 1.30 % |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF q4 + encoder q8 | 3.65 % | 2.8 % – 4.8 % | 2.7 % | 3.0 % | 3.4 % | 2.2 % | 6.9 % | 1.49 % |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF q8 | 3.69 % | 2.9 % – 4.8 % | 2.7 % | 3.3 % | 3.8 % | 1.8 % | 6.8 % | 1.66 % |
| Cohere Transcribe 2.0 nano · Rust + libtorch, 5-minute windows | 3.72 % | 2.9 % – 4.8 % | 3.0 % | 3.1 % | 3.8 % | 2.4 % | 6.2 % | 1.46 % |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF bf16 | 3.78 % | 3.0 % – 4.9 % | 3.0 % | 2.8 % | 4.8 % | 2.0 % | 6.3 % | 1.62 % |
| Cohere Transcribe 2.0 nano · Rust + libtorch, own segmentation | 3.79 % | 3.0 % – 4.9 % | 3.0 % | 3.1 % | 3.8 % | 2.4 % | 6.5 % | 1.47 % |
| Rumble 2 Flash · PyTorch fp32 | 4.07 % | 3.2 % – 5.4 % | 2.9 % | 2.8 % | 6.2 % | 2.4 % | 6.0 % | 1.56 % |
| Whisper large-v3-turbo · faster-whisper float32, batches of 8, beam 1 | 4.19 % | 3.5 % – 5.2 % | 3.5 % | 3.9 % | 5.2 % | 2.6 % | 5.7 % | 1.71 % |
| Whisper large-v3-turbo · faster-whisper int8, sequential, beam 1, no previous text | 4.38 % | 3.6 % – 5.5 % | 3.0 % | 4.3 % | 5.7 % | 2.4 % | 6.5 % | 1.74 % |
| Whisper large-v3-turbo · faster-whisper int8, batches of 16, beam 1 | 4.41 % | 3.7 % – 5.5 % | 3.8 % | 4.4 % | 5.4 % | 2.6 % | 5.7 % | 1.82 % |
| Whisper large-v3-turbo · faster-whisper int8, batches of 4, beam 1 | 4.41 % | 3.7 % – 5.5 % | 3.8 % | 4.4 % | 5.4 % | 2.6 % | 5.7 % | 1.82 % |
| Whisper large-v3-turbo · faster-whisper int8, batches of 8, beam 1 | 4.41 % | 3.7 % – 5.5 % | 3.8 % | 4.4 % | 5.4 % | 2.6 % | 5.7 % | 1.82 % |
| Whisper large-v3 · faster-whisper int8, batches of 8, beam 1 | 4.52 % | 3.4 % – 5.8 % | 3.0 % | 3.9 % | 4.2 % | 5.3 % | 6.2 % | 2.08 % |
| Parakeet-TDT 0.6B v3 · ONNX fp32 | 4.67 % | 3.7 % – 6.1 % | 3.8 % | 3.7 % | 6.1 % | 2.6 % | 7.1 % | 1.81 % |
| Whisper large-v3-turbo · faster-whisper int8, sequential, beam 1 | 4.70 % | 3.7 % – 5.8 % | 3.0 % | 5.0 % | 5.2 % | 4.4 % | 5.9 % | 2.02 % |
| Whisper large-v3-turbo · OpenVINO int8 | 4.95 % | 3.6 % – 7.1 % | 3.5 % | 7.9 % | 4.9 % | 2.2 % | 6.2 % | 2.56 % |
| Whisper medium · faster-whisper int8, batches of 8, beam 1 | 4.97 % | 4.1 % – 6.4 % | 3.3 % | 3.9 % | 7.7 % | 3.3 % | 6.6 % | 1.96 % |
| Canary 1B v2 · ONNX int8 | 5.10 % | 4.2 % – 6.4 % | 3.5 % | 5.7 % | 6.2 % | 3.1 % | 6.9 % | 1.97 % |
| Whisper large-v3 · faster-whisper int8, batches of 4 | 5.18 % | 3.7 % – 6.6 % | 4.1 % | 5.0 % | 4.1 % | 6.6 % | 6.0 % | 2.86 % |
| Qwen3-ASR 0.6B · PyTorch fp32 | 5.55 % | 4.6 % – 6.7 % | 5.3 % | 5.0 % | 6.7 % | 4.8 % | 5.9 % | 2.03 % |
| Parakeet-TDT 0.6B v3 · ONNX int8 | 5.69 % | 4.7 % – 7.2 % | 3.3 % | 5.0 % | 7.8 % | 3.5 % | 8.8 % | 2.49 % |
| Whisper large-v3-turbo · faster-whisper int8 | 5.88 % | 3.8 % – 8.1 % | 3.0 % | 7.2 % | 4.4 % | 8.1 % | 6.6 % | 3.43 % |
| Whisper large-v3-turbo · faster-whisper int8, sequential, beam 1, no voice detector | 5.97 % | 4.4 % – 8.1 % | 3.3 % | 8.3 % | 5.3 % | 2.6 % | 10.3 % | 3.18 % |
| Whisper large-v3-turbo · faster-whisper int8, batches of 16 | 6.20 % | 4.0 % – 8.3 % | 3.7 % | 3.7 % | 5.3 % | 12.8 % | 5.6 % | 3.74 % |
| Whisper large-v3-turbo · faster-whisper int8, batches of 8 | 6.20 % | 4.0 % – 8.3 % | 3.7 % | 3.7 % | 5.3 % | 12.8 % | 5.6 % | 3.74 % |
| Whisper medium · faster-whisper int8, batches of 8 | 6.24 % | 4.7 % – 9.5 % | 3.2 % | 3.1 % | 15.7 % | 2.6 % | 6.5 % | 3.40 % |
| Whisper medium · faster-whisper int8, beam 1 | 6.98 % | 4.7 % – 9.4 % | 5.1 % | 4.3 % | 7.3 % | 11.5 % | 6.8 % | 4.06 % |
| Whisper medium · faster-whisper int8 (reference setup) | 8.21 % | 5.7 % – 11.1 % | 4.1 % | 9.8 % | 7.3 % | 8.4 % | 11.5 % | 5.72 % |
| Whisper small · faster-whisper int8 | 9.08 % | 7.2 % – 11.8 % | 7.5 % | 12.4 % | 12.8 % | 5.3 % | 7.4 % | 4.30 % |
| Whisper large-v3-turbo · whisper.cpp q5_0 | 38.28 % | 11.2 % – 94.4 % | 3.0 % | 6.1 % | 4.5 % | 8.1 % | 169.6 % | 26.45 % |

What the table shows:

- Cohere Transcribe 2.0 nano has the lowest mean, 3.38 %. Its interval, 2.6 % to 4.4 %, overlaps those of Rumble 2 Flash and of the best Whisper large-v3 turbo runs, so the study cannot tell them apart by this figure alone. It does not overlap the interval of the reference setup, 5.7 % to 11.1 %.
- The six PyTorch and Rust runs of Cohere Transcribe that cut the audio by voice give the same figures to the last digit. Batches and sorting change the speed, not the text.
- English is the language in which Cohere Transcribe makes the most errors, 6.5 %; Italian the fewest, 1.8 %.
- Some Whisper runs with a beam of 5 fail in one language: 12.8 % in Italian for large-v3 turbo in batches, 15.7 % in French for medium in batches.
- Whisper large-v3 turbo with `whisper.cpp` at 5 bits writes the same text again and again in English, where it reaches 169.6 %. A WER above 100 % means the model wrote more wrong words than the transcript has words.

### Kinds of error

The WER is the sum of three kinds of error, each as a share of the words of the human transcript.

| Model and settings | WER | Substituted | Deleted | Inserted |
|---|---|---|---|---|
| Cohere Transcribe 2.0 nano · PyTorch fp32, batches of 4 | 3.38 % | 2.60 % | 0.57 % | 0.22 % |
| Cohere Transcribe 2.0 nano · PyTorch fp32, no batches | 3.38 % | 2.60 % | 0.57 % | 0.22 % |
| Cohere Transcribe 2.0 nano · PyTorch fp32, batches of 8 | 3.38 % | 2.60 % | 0.57 % | 0.22 % |
| Cohere Transcribe 2.0 nano · PyTorch fp32, batches of 8 sorted by length | 3.38 % | 2.60 % | 0.57 % | 0.22 % |
| Cohere Transcribe 2.0 nano · Rust + libtorch, voice segments | 3.38 % | 2.60 % | 0.57 % | 0.22 % |
| Cohere Transcribe 2.0 nano · PyTorch fp32, batches of 4 sorted by length | 3.38 % | 2.60 % | 0.57 % | 0.22 % |
| Cohere Transcribe 2.0 nano · PyTorch fp32, fixed 30 s pieces, no voice detector | 3.45 % | 2.89 % | 0.34 % | 0.23 % |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF q4 + encoder q8 | 3.65 % | 2.71 % | 0.64 % | 0.30 % |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF q8 | 3.69 % | 2.81 % | 0.63 % | 0.25 % |
| Cohere Transcribe 2.0 nano · Rust + libtorch, 5-minute windows | 3.72 % | 2.98 % | 0.47 % | 0.28 % |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF bf16 | 3.78 % | 2.91 % | 0.60 % | 0.27 % |
| Cohere Transcribe 2.0 nano · Rust + libtorch, own segmentation | 3.79 % | 3.01 % | 0.50 % | 0.28 % |
| Rumble 2 Flash · PyTorch fp32 | 4.07 % | 3.26 % | 0.48 % | 0.33 % |
| Whisper large-v3-turbo · faster-whisper float32, batches of 8, beam 1 | 4.19 % | 3.24 % | 0.72 % | 0.22 % |
| Whisper large-v3-turbo · faster-whisper int8, sequential, beam 1, no previous text | 4.38 % | 3.56 % | 0.52 % | 0.30 % |
| Whisper large-v3-turbo · faster-whisper int8, batches of 16, beam 1 | 4.41 % | 3.41 % | 0.69 % | 0.32 % |
| Whisper large-v3-turbo · faster-whisper int8, batches of 4, beam 1 | 4.41 % | 3.41 % | 0.69 % | 0.32 % |
| Whisper large-v3-turbo · faster-whisper int8, batches of 8, beam 1 | 4.41 % | 3.41 % | 0.69 % | 0.32 % |
| Whisper large-v3 · faster-whisper int8, batches of 8, beam 1 | 4.52 % | 3.09 % | 1.19 % | 0.25 % |
| Parakeet-TDT 0.6B v3 · ONNX fp32 | 4.67 % | 3.61 % | 0.57 % | 0.49 % |
| Whisper large-v3-turbo · faster-whisper int8, sequential, beam 1 | 4.70 % | 3.39 % | 0.53 % | 0.77 % |
| Whisper large-v3-turbo · OpenVINO int8 | 4.95 % | 3.26 % | 1.51 % | 0.18 % |
| Whisper medium · faster-whisper int8, batches of 8, beam 1 | 4.97 % | 3.96 % | 0.67 % | 0.34 % |
| Canary 1B v2 · ONNX int8 | 5.10 % | 3.88 % | 0.51 % | 0.71 % |
| Whisper large-v3 · faster-whisper int8, batches of 4 | 5.18 % | 2.82 % | 2.18 % | 0.17 % |
| Qwen3-ASR 0.6B · PyTorch fp32 | 5.55 % | 4.39 % | 0.74 % | 0.42 % |
| Parakeet-TDT 0.6B v3 · ONNX int8 | 5.69 % | 4.04 % | 0.82 % | 0.82 % |
| Whisper large-v3-turbo · faster-whisper int8 | 5.88 % | 3.19 % | 1.68 % | 1.02 % |
| Whisper large-v3-turbo · faster-whisper int8, sequential, beam 1, no voice detector | 5.97 % | 3.26 % | 1.35 % | 1.36 % |
| Whisper large-v3-turbo · faster-whisper int8, batches of 16 | 6.20 % | 3.16 % | 2.79 % | 0.25 % |
| Whisper large-v3-turbo · faster-whisper int8, batches of 8 | 6.20 % | 3.16 % | 2.79 % | 0.25 % |
| Whisper medium · faster-whisper int8, batches of 8 | 6.24 % | 3.53 % | 2.41 % | 0.30 % |
| Whisper medium · faster-whisper int8, beam 1 | 6.98 % | 3.87 % | 2.61 % | 0.50 % |
| Whisper medium · faster-whisper int8 (reference setup) | 8.21 % | 3.66 % | 4.20 % | 0.36 % |
| Whisper small · faster-whisper int8 | 9.08 % | 5.83 % | 2.69 % | 0.55 % |
| Whisper large-v3-turbo · whisper.cpp q5_0 | 38.28 % | 9.84 % | 2.07 % | 26.37 % |

The reference setup deletes 4.20 % of the words: more than half of its errors are words it does not write. Cohere Transcribe deletes 0.57 %.

## Sentences skipped

A sentence counts as skipped when at least 80 % of its words are missing from the text of the model. The five recordings hold 125 sentences.

| Model and settings | Sentences skipped (of 125) | Spanish | Portuguese | French | Italian | English |
|---|---|---|---|---|---|---|
| Cohere Transcribe 2.0 nano · PyTorch fp32, batches of 4 | 0 | 0 | 0 | 0 | 0 | 0 |
| Cohere Transcribe 2.0 nano · PyTorch fp32, no batches | 0 | 0 | 0 | 0 | 0 | 0 |
| Cohere Transcribe 2.0 nano · PyTorch fp32, batches of 8 | 0 | 0 | 0 | 0 | 0 | 0 |
| Cohere Transcribe 2.0 nano · PyTorch fp32, batches of 8 sorted by length | 0 | 0 | 0 | 0 | 0 | 0 |
| Cohere Transcribe 2.0 nano · Rust + libtorch, voice segments | 0 | 0 | 0 | 0 | 0 | 0 |
| Cohere Transcribe 2.0 nano · PyTorch fp32, batches of 4 sorted by length | 0 | 0 | 0 | 0 | 0 | 0 |
| Cohere Transcribe 2.0 nano · PyTorch fp32, fixed 30 s pieces, no voice detector | 0 | 0 | 0 | 0 | 0 | 0 |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF q4 + encoder q8 | 0 | 0 | 0 | 0 | 0 | 0 |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF q8 | 0 | 0 | 0 | 0 | 0 | 0 |
| Cohere Transcribe 2.0 nano · Rust + libtorch, 5-minute windows | 0 | 0 | 0 | 0 | 0 | 0 |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF bf16 | 0 | 0 | 0 | 0 | 0 | 0 |
| Cohere Transcribe 2.0 nano · Rust + libtorch, own segmentation | 0 | 0 | 0 | 0 | 0 | 0 |
| Rumble 2 Flash · PyTorch fp32 | 0 | 0 | 0 | 0 | 0 | 0 |
| Whisper large-v3-turbo · faster-whisper float32, batches of 8, beam 1 | 0 | 0 | 0 | 0 | 0 | 0 |
| Whisper large-v3-turbo · faster-whisper int8, sequential, beam 1, no previous text | 0 | 0 | 0 | 0 | 0 | 0 |
| Whisper large-v3-turbo · faster-whisper int8, batches of 16, beam 1 | 0 | 0 | 0 | 0 | 0 | 0 |
| Whisper large-v3-turbo · faster-whisper int8, batches of 4, beam 1 | 0 | 0 | 0 | 0 | 0 | 0 |
| Whisper large-v3-turbo · faster-whisper int8, batches of 8, beam 1 | 0 | 0 | 0 | 0 | 0 | 0 |
| Whisper large-v3 · faster-whisper int8, batches of 8, beam 1 | 0 | 0 | 0 | 0 | 0 | 0 |
| Parakeet-TDT 0.6B v3 · ONNX fp32 | 0 | 0 | 0 | 0 | 0 | 0 |
| Whisper large-v3-turbo · faster-whisper int8, sequential, beam 1 | 0 | 0 | 0 | 0 | 0 | 0 |
| Whisper medium · faster-whisper int8, batches of 8, beam 1 | 0 | 0 | 0 | 0 | 0 | 0 |
| Canary 1B v2 · ONNX int8 | 0 | 0 | 0 | 0 | 0 | 0 |
| Whisper large-v3 · faster-whisper int8, batches of 4 | 0 | 0 | 0 | 0 | 0 | 0 |
| Qwen3-ASR 0.6B · PyTorch fp32 | 0 | 0 | 0 | 0 | 0 | 0 |
| Parakeet-TDT 0.6B v3 · ONNX int8 | 0 | 0 | 0 | 0 | 0 | 0 |
| Whisper large-v3-turbo · OpenVINO int8 | 1 | 0 | 1 | 0 | 0 | 0 |
| Whisper large-v3-turbo · faster-whisper int8 | 1 | 0 | 0 | 0 | 1 | 0 |
| Whisper large-v3-turbo · faster-whisper int8, sequential, beam 1, no voice detector | 1 | 0 | 0 | 0 | 0 | 1 |
| Whisper medium · faster-whisper int8, beam 1 | 1 | 0 | 0 | 0 | 1 | 0 |
| Whisper large-v3-turbo · faster-whisper int8, batches of 16 | 2 | 0 | 0 | 0 | 2 | 0 |
| Whisper large-v3-turbo · faster-whisper int8, batches of 8 | 2 | 0 | 0 | 0 | 2 | 0 |
| Whisper small · faster-whisper int8 | 2 | 0 | 2 | 0 | 0 | 0 |
| Whisper medium · faster-whisper int8, batches of 8 | 3 | 0 | 0 | 3 | 0 | 0 |
| Whisper medium · faster-whisper int8 (reference setup) | 3 | 0 | 1 | 0 | 0 | 2 |
| Whisper large-v3-turbo · whisper.cpp q5_0 | 16 | 0 | 1 | 0 | 1 | 14 |

No Cohere Transcribe, Parakeet, Canary, Rumble or Qwen3-ASR run skipped a sentence. Among the Whisper runs with `faster-whisper`, every batched run with a beam of 1 skipped none, and the batched runs of large-v3 turbo and medium with a beam of 5 skipped two or three.

## Punctuation and capitals

Subtitles need the full stops, commas and capital letters to be in place. The study measured both as an *F1*, a figure between 0 and 100 % that combines the marks placed wrongly and the marks missed, counted only on the words the model recognised correctly.

| Model and settings | Punctuation F1 | Capitalisation F1 |
|---|---|---|
| Cohere Transcribe 2.0 nano · PyTorch fp32, fixed 30 s pieces, no voice detector | 80.4 % | 85.9 % |
| Whisper large-v3-turbo · faster-whisper int8 | 79.8 % | 86.3 % |
| Whisper large-v3-turbo · faster-whisper int8, sequential, beam 1 | 79.7 % | 86.4 % |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF q8 | 78.5 % | 88.1 % |
| Whisper large-v3-turbo · whisper.cpp q5_0 | 78.3 % | 85.7 % |
| Cohere Transcribe 2.0 nano · PyTorch fp32, batches of 4 | 77.8 % | 88.1 % |
| Cohere Transcribe 2.0 nano · PyTorch fp32, no batches | 77.8 % | 88.1 % |
| Cohere Transcribe 2.0 nano · PyTorch fp32, batches of 8 | 77.8 % | 88.1 % |
| Cohere Transcribe 2.0 nano · PyTorch fp32, batches of 8 sorted by length | 77.8 % | 88.1 % |
| Cohere Transcribe 2.0 nano · Rust + libtorch, voice segments | 77.8 % | 88.1 % |
| Cohere Transcribe 2.0 nano · PyTorch fp32, batches of 4 sorted by length | 77.8 % | 88.1 % |
| Rumble 2 Flash · PyTorch fp32 | 77.7 % | 88.1 % |
| Cohere Transcribe 2.0 nano · Rust + libtorch, 5-minute windows | 77.6 % | 85.9 % |
| Whisper large-v3-turbo · faster-whisper int8, sequential, beam 1, no voice detector | 77.6 % | 85.8 % |
| Cohere Transcribe 2.0 nano · Rust + libtorch, own segmentation | 77.5 % | 85.6 % |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF bf16 | 77.3 % | 88.1 % |
| Whisper medium · faster-whisper int8, beam 1 | 76.6 % | 84.8 % |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF q4 + encoder q8 | 76.5 % | 87.9 % |
| Whisper large-v3-turbo · faster-whisper int8, sequential, beam 1, no previous text | 76.1 % | 86.8 % |
| Whisper large-v3-turbo · OpenVINO int8 | 75.6 % | 85.5 % |
| Whisper medium · faster-whisper int8, batches of 8 | 75.5 % | 86.1 % |
| Whisper medium · faster-whisper int8, batches of 8, beam 1 | 74.5 % | 85.6 % |
| Canary 1B v2 · ONNX int8 | 74.4 % | 84.0 % |
| Parakeet-TDT 0.6B v3 · ONNX int8 | 74.0 % | 83.0 % |
| Whisper small · faster-whisper int8 | 73.5 % | 85.8 % |
| Parakeet-TDT 0.6B v3 · ONNX fp32 | 73.5 % | 83.6 % |
| Whisper large-v3-turbo · faster-whisper float32, batches of 8, beam 1 | 73.5 % | 81.6 % |
| Whisper medium · faster-whisper int8 (reference setup) | 73.4 % | 86.2 % |
| Whisper large-v3-turbo · faster-whisper int8, batches of 16 | 73.0 % | 79.6 % |
| Whisper large-v3-turbo · faster-whisper int8, batches of 8 | 73.0 % | 79.6 % |
| Whisper large-v3-turbo · faster-whisper int8, batches of 16, beam 1 | 72.8 % | 81.2 % |
| Whisper large-v3-turbo · faster-whisper int8, batches of 4, beam 1 | 72.8 % | 81.2 % |
| Whisper large-v3-turbo · faster-whisper int8, batches of 8, beam 1 | 72.8 % | 81.2 % |
| Qwen3-ASR 0.6B · PyTorch fp32 | 71.7 % | 83.9 % |
| Whisper large-v3 · faster-whisper int8, batches of 8, beam 1 | 69.8 % | 77.8 % |
| Whisper large-v3 · faster-whisper int8, batches of 4 | 69.8 % | 76.2 % |

The models differ less here than in the WER: punctuation goes from 69.8 % to 80.4 %. Cohere Transcribe reaches 77.8 % in punctuation and 88.1 % in capitals; Whisper large-v3 is last in both.

## Noise, music and other voices

Twelve of the runs also transcribed one clean recording in Spanish and three copies of it with noise, music or a murmur of other voices (*babble*) added 10 dB below the speech. The figures are the WER of each copy.

| Model and settings | Clean | Noise 10 dB | Music 10 dB | Babble 10 dB |
|---|---|---|---|---|
| Cohere Transcribe 2.0 nano · PyTorch fp32, batches of 4 | 3.0 % | 3.0 % | 2.3 % | 4.4 % |
| Cohere Transcribe 2.0 nano · PyTorch fp32, batches of 8 sorted by length | 3.0 % | 3.0 % | 2.3 % | 4.4 % |
| Cohere Transcribe 2.0 nano · Rust + libtorch, voice segments | 3.0 % | 3.0 % | 2.3 % | 4.4 % |
| Cohere Transcribe 2.0 nano · PyTorch fp32, batches of 4 sorted by length | 3.0 % | 3.0 % | 2.3 % | 4.4 % |
| Cohere Transcribe 2.0 nano · PyTorch fp32, fixed 30 s pieces, no voice detector | 2.4 % | 2.6 % | 2.3 % | 3.1 % |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF q4 + encoder q8 | 2.6 % | 2.8 % | 2.3 % | 4.4 % |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF q8 | 3.2 % | 2.3 % | 2.2 % | 4.8 % |
| Cohere Transcribe 2.0 nano · Rust + libtorch, 5-minute windows | 2.4 % | 2.4 % | 2.2 % | 3.1 % |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF bf16 | 3.0 % | 3.3 % | 2.6 % | 4.2 % |
| Cohere Transcribe 2.0 nano · Rust + libtorch, own segmentation | 2.4 % | 2.3 % | 2.2 % | 3.1 % |
| Whisper large-v3-turbo · faster-whisper int8, batches of 8, beam 1 | 2.1 % | 1.9 % | 1.8 % | 1.8 % |
| Parakeet-TDT 0.6B v3 · ONNX fp32 | 3.3 % | 9.4 % | 6.8 % | 4.8 % |

- Whisper large-v3 turbo is the most robust: between 1.8 % and 2.1 % in the four copies.
- Cohere Transcribe keeps 3.0 % with noise and rises to 4.4 % with other voices.
- Parakeet goes from 3.3 % clean to 9.4 % with noise.

These figures are for Spanish only. They are not comparable with the means of the five languages above.

## Text where no one speaks

A model can write words during silence, music or applause. The study counted them on a recording of ten minutes that has 2 minutes 55 seconds without speech, and counted the *repetition loops*: places where the same four words in a row appear three times.

| Model and settings | Invented words on the clip | Repetition loops |
|---|---|---|
| Cohere Transcribe 2.0 nano · PyTorch fp32, batches of 4 | 0 | 0 |
| Cohere Transcribe 2.0 nano · PyTorch fp32, batches of 8 sorted by length | 0 | 0 |
| Cohere Transcribe 2.0 nano · Rust + libtorch, voice segments | 0 | 0 |
| Cohere Transcribe 2.0 nano · PyTorch fp32, batches of 4 sorted by length | 0 | 0 |
| Cohere Transcribe 2.0 nano · PyTorch fp32, fixed 30 s pieces, no voice detector | 0 | 0 |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF q4 + encoder q8 | 0 | 0 |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF q8 | 0 | 0 |
| Cohere Transcribe 2.0 nano · Rust + libtorch, 5-minute windows | 0 | 0 |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF bf16 | 0 | 0 |
| Cohere Transcribe 2.0 nano · Rust + libtorch, own segmentation | 0 | 0 |
| Whisper large-v3-turbo · faster-whisper int8, batches of 8, beam 1 | 0 | 0 |
| Parakeet-TDT 0.6B v3 · ONNX fp32 | 2 | 0 |

Only Parakeet wrote words where no one speaks, two in the whole recording.

## Subtitle timing

A subtitle must appear when the sentence starts. The study compared, for each subtitle start of the reference, the time the model gives to the same word, on the same ten-minute recording. The table gives the typical distance (median), the distance nine starts of every ten stay under (90th percentile), the part of the distance that is constant, and what remains once that constant part is removed.

| Model and settings | Median | 90th percentile | Constant offset | 90th percentile after removing the offset |
|---|---|---|---|---|
| Whisper large-v3-turbo · faster-whisper int8, batches of 8, beam 1 | 110 ms | 327 ms | +66 ms | 270 ms |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF bf16 | 271 ms | 551 ms | +238 ms | 473 ms |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF q4 + encoder q8 | 280 ms | 541 ms | +238 ms | 421 ms |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF q8 | 280 ms | 543 ms | +238 ms | 430 ms |
| Parakeet-TDT 0.6B v3 · ONNX fp32 | 389 ms | 550 ms | +389 ms | 214 ms |
| Cohere Transcribe 2.0 nano · PyTorch fp32, batches of 8 sorted by length | 446 ms | 609 ms | +446 ms | 185 ms |
| Cohere Transcribe 2.0 nano · Rust + libtorch, voice segments | 446 ms | 609 ms | +446 ms | 185 ms |
| Cohere Transcribe 2.0 nano · PyTorch fp32, batches of 4 sorted by length | 446 ms | 609 ms | +446 ms | 185 ms |
| Cohere Transcribe 2.0 nano · PyTorch fp32, fixed 30 s pieces, no voice detector | 451 ms | 605 ms | +451 ms | 184 ms |
| Cohere Transcribe 2.0 nano · Rust + libtorch, own segmentation | 451 ms | 605 ms | +451 ms | 184 ms |
| Cohere Transcribe 2.0 nano · Rust + libtorch, 5-minute windows | 451 ms | 605 ms | +451 ms | 184 ms |
| Cohere Transcribe 2.0 nano · PyTorch fp32, batches of 4 | 452 ms | 609 ms | +452 ms | 184 ms |

- Whisper large-v3 turbo is the closest without any correction: 110 ms of median.
- Cohere Transcribe is 446 ms late, and almost all of it is a constant offset. Once that offset is removed, nine starts of every ten are within 185 ms, among the best figures of the table.
- That is why the service takes the word times from the model and starts each segment 0.4 seconds before its first word.
- The llama.cpp runs do not give word times, so their timing is the worst once corrected.

## Speed and memory

Speed is written `×`: hours of audio transcribed per hour of clock, with one transcription on 8 threads. *Cores used* is processor time divided by clock time. *Peak memory* is the highest resident memory of the process, sampled every 0.2 seconds; the GB column is the MB column divided by 1024. *Model load* is the time to load the model, which is not part of the speed.

| Model and settings | Speed | Minutes per hour of audio | Cores used | Peak memory | Peak memory (MB) | Model load |
|---|---|---|---|---|---|---|
| Cohere Transcribe 2.0 nano · Rust + libtorch, 5-minute windows | 40.1× | 1.5 | 7.9 | 4.3 GB | 4439 | 0.9 s |
| Cohere Transcribe 2.0 nano · Rust + libtorch, own segmentation | 38.1× | 1.6 | 8.0 | 4.4 GB | 4536 | 0.9 s |
| Cohere Transcribe 2.0 nano · PyTorch fp32, batches of 8 sorted by length | 33.3× | 1.8 | 7.7 | 4.6 GB | 4711 | 3.2 s |
| Cohere Transcribe 2.0 nano · PyTorch fp32, batches of 4 sorted by length | 31.8× | 1.9 | 7.7 | 4.2 GB | 4252 | 3.7 s |
| Cohere Transcribe 2.0 nano · PyTorch fp32, fixed 30 s pieces, no voice detector | 31.2× | 1.9 | 7.9 | 4.9 GB | 4978 | 3.2 s |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF q4 + encoder q8 | 28.8× | 2.1 | 7.8 | 1.6 GB | 1595 | 0.8 s |
| Parakeet-TDT 0.6B v3 · ONNX int8 | 27.7× | 2.2 | 10.8 | 2.6 GB | 2685 | 1.7 s |
| Cohere Transcribe 2.0 nano · PyTorch fp32, batches of 8 | 23.7× | 2.5 | 7.7 | 4.8 GB | 4950 | 3.4 s |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF q8 | 22.6× | 2.7 | 7.8 | 1.6 GB | 1604 | 0.6 s |
| Cohere Transcribe 2.0 nano · PyTorch fp32, batches of 4 | 22.3× | 2.7 | 7.8 | 3.9 GB | 3998 | 4.1 s |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF bf16 | 22.2× | 2.7 | 7.8 | 1.9 GB | 1993 | 0.9 s |
| Parakeet-TDT 0.6B v3 · ONNX fp32 | 19.7× | 3.0 | 10.3 | 3.4 GB | 3522 | 12.6 s |
| Cohere Transcribe 2.0 nano · Rust + libtorch, voice segments | 18.4× | 3.3 | 7.8 | 3.9 GB | 3970 | 0.9 s |
| Cohere Transcribe 2.0 nano · PyTorch fp32, no batches | 15.5× | 3.9 | 7.9 | 3.6 GB | 3648 | 3.2 s |
| Whisper small · faster-whisper int8 | 13.9× | 4.3 | 7.9 | 1.4 GB | 1437 | 1.8 s |
| Rumble 2 Flash · PyTorch fp32 | 11.3× | 5.3 | 7.8 | 4.1 GB | 4244 | 3.3 s |
| Whisper medium · faster-whisper int8, batches of 8, beam 1 | 10.4× | 5.7 | 7.7 | 4.5 GB | 4650 | 3.0 s |
| Whisper large-v3-turbo · faster-whisper int8, batches of 8 | 10.1× | 6.0 | 7.6 | 4.0 GB | 4104 | 2.9 s |
| Whisper large-v3-turbo · faster-whisper int8, batches of 8, beam 1 | 10.0× | 6.0 | 7.5 | 3.9 GB | 3968 | 2.1 s |
| Whisper large-v3-turbo · faster-whisper int8, batches of 4, beam 1 | 10.0× | 6.0 | 7.7 | 2.9 GB | 2978 | 2.3 s |
| Whisper large-v3-turbo · faster-whisper int8, batches of 16, beam 1 | 9.7× | 6.2 | 7.4 | 4.3 GB | 4432 | 2.5 s |
| Whisper large-v3-turbo · faster-whisper int8, batches of 16 | 8.8× | 6.8 | 7.4 | 4.5 GB | 4627 | 4.2 s |
| Whisper large-v3-turbo · OpenVINO int8 | 8.2× | 7.3 | 6.4 | 2.7 GB | 2759 | 4.7 s |
| Canary 1B v2 · ONNX int8 | 8.0× | 7.5 | 9.1 | 3.6 GB | 3733 | 2.1 s |
| Whisper medium · faster-whisper int8, batches of 8 | 7.2× | 8.4 | 7.7 | 6.4 GB | 6505 | 2.9 s |
| Whisper medium · faster-whisper int8, beam 1 | 7.0× | 8.5 | 7.9 | 3.6 GB | 3733 | 2.7 s |
| Whisper large-v3-turbo · faster-whisper int8, sequential, beam 1, no previous text | 6.3× | 9.5 | 7.4 | 2.4 GB | 2434 | 2.3 s |
| Whisper large-v3 · faster-whisper int8, batches of 8, beam 1 | 5.6× | 10.6 | 7.5 | 7.7 GB | 7889 | 4.8 s |
| Qwen3-ASR 0.6B · PyTorch fp32 | 5.3× | 11.2 | 7.8 | 5.2 GB | 5363 | 4.5 s |
| Whisper large-v3-turbo · faster-whisper int8 | 5.0× | 12.1 | 7.7 | 2.5 GB | 2554 | 3.2 s |
| Whisper large-v3-turbo · faster-whisper int8, sequential, beam 1 | 4.8× | 12.4 | 7.4 | 2.5 GB | 2560 | 3.7 s |
| Whisper medium · faster-whisper int8 (reference setup) | 4.5× | 13.3 | 7.9 | 3.6 GB | 3735 | 3.4 s |
| Whisper large-v3-turbo · faster-whisper float32, batches of 8, beam 1 | 4.5× | 13.4 | 7.5 | 6.3 GB | 6422 | 3.6 s |
| Whisper large-v3 · faster-whisper int8, batches of 4 | 4.3× | 13.8 | 7.7 | 6.7 GB | 6860 | 5.7 s |
| Whisper large-v3-turbo · faster-whisper int8, sequential, beam 1, no voice detector | 3.7× | 16.2 | 7.3 | 2.5 GB | 2568 | 2.1 s |
| Whisper large-v3-turbo · whisper.cpp q5_0 | 2.5× | 23.6 | 8.0 | 1.4 GB | 1394 | 0.5 s |
| Qwen3-ASR 1.7B · PyTorch bf16 | 1.0× | 61.4 | 7.7 | 4.9 GB | 5012 | 4.3 s |
| Cohere Transcribe 2.0 (2B) · PyTorch bf16 | 0.9× | 67.8 | 5.4 | 4.9 GB | 5062 | 5.6 s |
| Granite Speech 5.0 2B · PyTorch bf16 (no official Italian) | 0.3× | 197.0 | 3.2 | 4.7 GB | 4804 | 4.0 s |

- The reference setup needs 13.3 minutes for one hour of audio. Cohere Transcribe in sorted batches of 4 needs 1.9.
- Only the Rust runtime is faster than sorted PyTorch with one transcription; see [Other runtimes for Cohere Transcribe](#other-runtimes-for-cohere-transcribe).
- Whisper large-v3 in batches of 8 peaks at 7.7 GB, next to the limit of 8 GB of the container.
- Speed with one transcription is not the whole picture. [Batching and parallelism](page:studies/batching-and-parallelism) shows what happens with several at once.

## Overall score

To order the runs in one list, the study gave each a score out of 100 made of six parts.

| Part | Points | How it is scored |
|---|---|---|
| Accuracy | 45 | From the mean WER: no points at 15 %, all of them at 3 % |
| Speed | 20 | From the speed with one transcription, on a logarithmic scale: no points at 2×, all of them at 30× |
| Noise | 10 | From the mean WER of the noisy recordings |
| Punctuation | 10 | From the punctuation F1: no points at 40 %, all of them at 90 % |
| Invented text | 10 | All the points when no word is invented |
| Memory | 5 | From the peak memory: no points at the limit of 8 GB |

A run that exceeds the limit of memory, or that has no WER for the five languages, gets no score. That leaves out the three models stopped in the probe.

| Model and settings | Total (of 100) | Accuracy (of 45) | Speed (of 20) | Noise (of 10) | Punctuation (of 10) | Invented text (of 10) | Memory (of 5) |
|---|---|---|---|---|---|---|---|
| Cohere Transcribe 2.0 nano · llama.cpp GGUF q4 + encoder q8 | 94.5 | 42.6 | 19.7 | 10.0 | 7.3 | 10.0 | 4.9 |
| Cohere Transcribe 2.0 nano · PyTorch fp32, batches of 4 sorted by length | 94.1 | 43.6 | 20.0 | 10.0 | 7.6 | 10.0 | 2.9 |
| Cohere Transcribe 2.0 nano · PyTorch fp32, fixed 30 s pieces, no voice detector | 93.8 | 43.3 | 20.0 | 10.0 | 8.1 | 10.0 | 2.4 |
| Cohere Transcribe 2.0 nano · PyTorch fp32, batches of 8 sorted by length | 93.7 | 43.6 | 20.0 | 10.0 | 7.6 | 10.0 | 2.6 |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF q8 | 92.9 | 42.4 | 17.9 | 10.0 | 7.7 | 10.0 | 4.9 |
| Cohere Transcribe 2.0 nano · Rust + libtorch, 5-minute windows | 92.6 | 42.3 | 20.0 | 10.0 | 7.5 | 10.0 | 2.8 |
| Cohere Transcribe 2.0 nano · Rust + libtorch, own segmentation | 92.3 | 42.1 | 20.0 | 10.0 | 7.5 | 10.0 | 2.7 |
| Cohere Transcribe 2.0 nano · PyTorch fp32, batches of 4 | 92.1 | 43.6 | 17.8 | 10.0 | 7.6 | 10.0 | 3.1 |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF bf16 | 92.0 | 42.1 | 17.8 | 10.0 | 7.5 | 10.0 | 4.6 |
| Cohere Transcribe 2.0 nano · PyTorch fp32, batches of 8 | 91.5 | 43.6 | 18.3 | 9.7 | 7.6 | 10.0 | 2.4 |
| Cohere Transcribe 2.0 nano · Rust + libtorch, voice segments | 90.7 | 43.6 | 16.4 | 10.0 | 7.6 | 10.0 | 3.2 |
| Cohere Transcribe 2.0 nano · PyTorch fp32, no batches | 89.3 | 43.6 | 15.1 | 9.7 | 7.6 | 10.0 | 3.4 |
| Parakeet-TDT 0.6B v3 · ONNX fp32 | 83.5 | 38.7 | 16.9 | 9.0 | 6.7 | 8.7 | 3.5 |
| Rumble 2 Flash · PyTorch fp32 | 83.4 | 41.0 | 12.8 | 9.1 | 7.5 | 10.0 | 2.9 |
| Parakeet-TDT 0.6B v3 · ONNX int8 | 83.0 | 34.9 | 19.4 | 7.8 | 6.8 | 10.0 | 4.1 |
| Whisper large-v3-turbo · faster-whisper int8, batches of 8, beam 1 | 81.3 | 39.7 | 11.9 | 10.0 | 6.6 | 10.0 | 3.2 |
| Whisper large-v3-turbo · faster-whisper int8, batches of 4, beam 1 | 80.8 | 39.7 | 11.9 | 8.8 | 6.6 | 10.0 | 3.9 |
| Whisper large-v3-turbo · faster-whisper int8, batches of 16, beam 1 | 79.5 | 39.7 | 11.6 | 8.8 | 6.6 | 10.0 | 2.8 |
| Whisper large-v3-turbo · faster-whisper int8, sequential, beam 1, no previous text | 78.7 | 39.8 | 8.5 | 8.9 | 7.2 | 10.0 | 4.3 |
| Whisper medium · faster-whisper int8, batches of 8, beam 1 | 77.7 | 37.6 | 12.2 | 8.4 | 6.9 | 10.0 | 2.6 |
| Whisper large-v3-turbo · OpenVINO int8 | 77.6 | 37.7 | 10.4 | 8.4 | 7.1 | 10.0 | 4.1 |
| Whisper large-v3-turbo · faster-whisper int8, sequential, beam 1 | 75.9 | 38.6 | 6.5 | 8.6 | 7.9 | 10.0 | 4.2 |
| Canary 1B v2 · ONNX int8 | 75.8 | 37.1 | 10.2 | 8.3 | 6.9 | 10.0 | 3.3 |
| Whisper large-v3-turbo · faster-whisper float32, batches of 8, beam 1 | 73.5 | 40.6 | 6.0 | 9.0 | 6.7 | 10.0 | 1.3 |
| Whisper large-v3-turbo · faster-whisper int8, batches of 8 | 71.9 | 33.0 | 11.9 | 7.3 | 6.6 | 10.0 | 3.1 |
| Whisper large-v3 · faster-whisper int8, batches of 8, beam 1 | 71.9 | 39.3 | 7.7 | 8.7 | 6.0 | 10.0 | 0.2 |
| Whisper large-v3-turbo · faster-whisper int8 | 70.7 | 34.2 | 6.7 | 7.6 | 8.0 | 10.0 | 4.2 |
| Whisper large-v3-turbo · faster-whisper int8, batches of 16 | 70.5 | 33.0 | 10.9 | 7.3 | 6.6 | 10.0 | 2.7 |
| Qwen3-ASR 0.6B · PyTorch fp32 | 69.0 | 35.4 | 7.2 | 7.9 | 6.3 | 10.0 | 2.1 |
| Whisper medium · faster-whisper int8, batches of 8 | 67.9 | 32.8 | 9.4 | 7.3 | 7.1 | 10.0 | 1.3 |
| Whisper large-v3 · faster-whisper int8, batches of 4 | 67.7 | 36.8 | 5.7 | 8.2 | 6.0 | 10.0 | 1.0 |
| Whisper large-v3-turbo · faster-whisper int8, sequential, beam 1, no voice detector | 67.6 | 33.8 | 4.6 | 7.5 | 7.5 | 10.0 | 4.2 |
| Whisper medium · faster-whisper int8, beam 1 | 66.7 | 30.1 | 9.3 | 6.7 | 7.3 | 10.0 | 3.3 |
| Whisper small · faster-whisper int8 | 63.2 | 22.2 | 14.3 | 4.9 | 6.7 | 10.0 | 5.0 |
| Whisper medium · faster-whisper int8 (reference setup) | 57.1 | 25.4 | 6.0 | 5.7 | 6.7 | 10.0 | 3.3 |
| Whisper large-v3-turbo · whisper.cpp q5_0 | 24.4 | 0.0 | 1.8 | 0.0 | 7.7 | 10.0 | 5.0 |

The twelve Cohere Transcribe runs take the first twelve places. The reference setup is next to last.

## What the Whisper settings change

The study ran Whisper large-v3 turbo and Whisper medium in several settings. The figures are in the tables above; this is what they show.

| Setting | Effect measured |
|---|---|
| Beam of 1 instead of 5 | Fewer errors and no skipped sentence. Large-v3 turbo in batches of 8: 4.41 % against 6.20 %. Medium in batches of 8: 4.97 % against 6.24 %. Medium one piece at a time: 6.98 % against 8.21 % |
| Batches instead of one piece at a time | About twice the speed with a beam of 1. Large-v3 turbo: 10.0× against 4.8×. Medium: 10.4× against 7.0×. More memory: 3.9 GB against 2.5 GB for large-v3 turbo |
| Size of the batch | Batches of 4, 8 and 16 give the same WER, 4.41 %, at 10.0×, 10.0× and 9.7×. Memory grows: 2.9 GB, 3.9 GB and 4.3 GB |
| No previous text | One piece at a time, large-v3 turbo: 4.38 % against 4.70 %, and 6.3× against 4.8× |
| No voice detector | More errors and slower: 5.97 % at 3.7×, with one sentence skipped |
| 32-bit weights instead of int8 | Slightly fewer errors, 4.19 % against 4.41 %, at less than half the speed, 4.5×, and 6.3 GB instead of 3.9 GB |
| OpenVINO instead of `faster-whisper` | 4.95 % at 8.2× with 2.7 GB, and one sentence skipped |
| `whisper.cpp` at 5 bits | 38.28 %: the model repeats text in English. 16 sentences skipped |

The engine of the service runs the Whisper models the way that came out best here: `faster-whisper`, int8, a beam of 1 and regions in batches.

## Models stopped in the probe

Three models of about two thousand million parameters were slower than 1.5 times real time on the two-minute excerpt and were not measured further. They have no WER.

| Model | Weights | Speed in the probe | Minutes per hour of audio | Peak memory | Note |
|---|---|---|---|---|---|
| Cohere Transcribe 2.0, the large model (2,000 million parameters) | bf16 | 0.9× (0.88) | 67.8 | 4.9 GB | |
| Qwen3-ASR 1.7B (2,038 million parameters) | bf16 | 1.0× (0.98) | 61.4 | 4.9 GB | |
| Granite Speech 5.0 2B (2,313 million parameters) | bf16 | 0.3× | 197.0 | 4.7 GB | It does not list Italian among its languages |

At those speeds one hour of audio takes an hour or more of machine.

## Models and settings not measured

### Slower variants

These are slower variants of models that were measured. They were not run: a slower variant of a model already measured does not change the order of the results.

| Model | Runtime and settings |
|---|---|
| Whisper medium, Whisper large-v3 | OpenVINO, int8 |
| Whisper medium | `whisper.cpp`, 5 bits |
| Whisper medium, Whisper large-v3 turbo | The original `openai-whisper` library, 32-bit weights |
| Whisper medium | `faster-whisper`, 32-bit weights |
| Whisper large-v3 | `faster-whisper`, one piece at a time, beam 5 |

### Excluded

These models were examined and not run, for the reason given.

| Model | Reason |
|---|---|
| Granite Speech 5.0 TurboCTC 470M | English only |
| Granite Speech 4.1 2B | The same languages as Granite Speech 5.0 2B: English, French, German, Spanish, Portuguese and Japanese. Italian only as a language to translate into |
| SOV-Transcribe-1 (26,000 million parameters), Nemotron 3.5 Transcribe (30,000 million) | They do not fit in 12 GB |
| Voxtral Mini Transcribe 2 | Offered only as a cloud service |
| Voxtral Mini 3B, Voxtral 4B Realtime | Too large for the limit of 8 GB without a graphics card |
| Whistle | No Portuguese |
| Distil-Whisper, Moonshine, Kyutai STT, SenseVoice | No single model of theirs covers the five languages |
| MMS, wav2vec 2.0, Vosk | They write no punctuation and no capitals, which subtitles need |
| SeamlessM4T | Its licence does not allow commercial use |
| GigaAM Multilingual, GigaAM Multilingual Large | A test in Spanish returned text mixed with Cyrillic letters |
| Fluid Speech Pro, Parakeet Ultra, Parakeet Redux, Nemotron 3.5 ASR Streaming 0.6B | No way to run them on a processor had been verified at the time |
| The models of two thousand million parameters in GGUF | They need a program built by a third party that was not run. The same models were tested with PyTorch |

## Other runtimes for Cohere Transcribe

The model that came first was also run with two runtimes that do not use Python, to see whether they were faster or lighter: a Rust program on the libtorch library (`cohere_transcribe_rs`, version 2.0.1) and llama.cpp with the model converted to its GGUF format. Both were built from their source code and ran inside the same limits of 20 cores and 8 GB.

### Quality of each variant

The table repeats the WER of the ten variants with the figures per language, the three noisy recordings in Spanish, the invented text and the punctuation.

| Variant | WER (mean) | Spanish | Portuguese | French | Italian | English | Noise 10 dB | Music 10 dB | Babble 10 dB | Invented text | Punctuation F1 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| PyTorch fp32, batches of 4 sorted by length | 3.38 % | 2.4 % | 3.0 % | 3.3 % | 1.8 % | 6.5 % | 3.0 % | 2.3 % | 4.4 % | 0.0 words/min | 77.8 % |
| PyTorch fp32, batches of 4 | 3.38 % | 2.4 % | 3.0 % | 3.3 % | 1.8 % | 6.5 % | 3.0 % | 2.3 % | 4.4 % | 0.0 words/min | 77.8 % |
| PyTorch fp32, batches of 8 sorted by length | 3.38 % | 2.4 % | 3.0 % | 3.3 % | 1.8 % | 6.5 % | 3.0 % | 2.3 % | 4.4 % | 0.0 words/min | 77.8 % |
| Rust + libtorch, voice segments | 3.38 % | 2.4 % | 3.0 % | 3.3 % | 1.8 % | 6.5 % | 3.0 % | 2.3 % | 4.4 % | 0.0 words/min | 77.8 % |
| PyTorch fp32, fixed 30 s pieces, no voice detector | 3.45 % | 3.0 % | 3.0 % | 3.7 % | 2.0 % | 5.6 % | 2.6 % | 2.3 % | 3.1 % | 0.0 words/min | 80.4 % |
| llama.cpp GGUF q4 + encoder q8 | 3.65 % | 2.7 % | 3.0 % | 3.4 % | 2.2 % | 6.9 % | 2.8 % | 2.3 % | 4.4 % | 0.0 words/min | 76.5 % |
| llama.cpp GGUF q8 | 3.69 % | 2.7 % | 3.3 % | 3.8 % | 1.8 % | 6.8 % | 2.3 % | 2.2 % | 4.8 % | 0.0 words/min | 78.5 % |
| Rust + libtorch, 5-minute windows | 3.72 % | 3.0 % | 3.1 % | 3.8 % | 2.4 % | 6.2 % | 2.4 % | 2.2 % | 3.1 % | 0.0 words/min | 77.6 % |
| llama.cpp GGUF bf16 | 3.78 % | 3.0 % | 2.8 % | 4.8 % | 2.0 % | 6.3 % | 3.3 % | 2.6 % | 4.2 % | 0.0 words/min | 77.3 % |
| Rust + libtorch, own segmentation | 3.79 % | 3.0 % | 3.1 % | 3.8 % | 2.4 % | 6.5 % | 2.3 % | 2.2 % | 3.1 % | 0.0 words/min | 77.5 % |

The Rust runtime with the same cut by voice writes the same text as PyTorch. The llama.cpp variants stay between 3.65 % and 3.78 %, inside the interval of the PyTorch result.

### Comparison

*Load test* in this table is the queue of the ten real recordings, about 4.3 hours of audio, described in [Batching and parallelism](page:studies/batching-and-parallelism#the-load-test).

| | PyTorch | Rust + libtorch | llama.cpp with GGUF |
|---|---|---|---|
| Memory with one transcription | 3.9 GB in batches of 4; 4.2 GB in sorted batches of 4 | 3.2 GB for the copy of the model each process holds; 4.9 GB in the load test with one process of 8 threads | 1.6 GB (1.0 GB at 8 bits and 1.4 GB at bf16 in the runs with several at once) |
| Speed, one transcription, 8 threads | 31.8× sorted | 40.1× with 5-minute windows, 38.1× with its own segmentation, 18.4× with voice segments | 28.8× at 4 bits, 22.6× at 8 bits, 22.2× at bf16 |
| Speed in the load test | 38.8× with 3 transcriptions of 6 threads, 5.0 GB | 25.8× with one process of 8 threads, 4.9 GB; 20.4× with 20 threads | 24.8× with 5 processes of 4 threads, 6.7 GB |
| Several at once | Several transcriptions in one process, with one copy of the model | One process per transcription. Three do not fit in 8 GB. Two (47× with 5-minute windows, 6.9 GB) run out of memory on recordings of half an hour | One process per transcription, 1.0 GB each; 6.7 GB with five |
| Word times | Yes, from the model | Yes, the same as PyTorch | No: the conversion leaves out that part of the model. The distance that the worst tenth of subtitle starts exceed goes from 0.18 s to 0.43 s |
| Language of the recording | Told by the model | It transcribes without being told the language, but does not say which one it was | The same as Rust |
| Long recordings | The audio is cut by voice; memory does not depend on the length | It cuts every 35 seconds and handles the whole recording as one batch: 7.6 GB for one hour sent whole | It rejects audio longer than one piece; the caller must cut it |
| Maturity | A published release of the `transformers` library | Version 2.0.1, of December 2026; its authors had tested these models only with the build for ARM processors on Linux | Support for this model was added in December 2026; the program warns that its audio path is experimental |
| Quality | 3.38 % | The same text and the same times as PyTorch with the same cut | 3.65 % to 3.78 % |
| Change it would need | Sorting the pieces by length | Rust and libtorch in the image, one process per transcription, and another way to tell the language | llama.cpp in the image, one process per transcription, another way to tell the language, and worse subtitle timing |

### Why they are not used

- **Rust.** With one transcription it is the fastest, but each process holds its own copy of the model, so three transcriptions at once do not fit in 8 GB. In the load test it reaches 25.8× where PyTorch reaches 38.8×. It does not return the language.
- **llama.cpp.** It uses less than half the memory, but it gives no word times, rejects long audio, returns no language and was experimental when measured. In the load test it reaches 24.8×.
- Neither is better than PyTorch once PyTorch sorts its batches by length.

## The real recordings

The ten real recordings have no human transcript. The study compared the models on them only by how much the text of each one departs from the text of the others, and that comparison gives no error rate. The recordings were used with their full length in the [load test](page:studies/batching-and-parallelism#the-load-test).
