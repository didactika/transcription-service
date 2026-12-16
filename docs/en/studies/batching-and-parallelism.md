---
title: Batching and parallelism
summary: What the study measured about giving the audio to the model in batches, sorting the pieces by length, the threads of one transcription, several transcriptions at once, a recording of one hour and a queue of ten recordings.
order: 30
---

The same model can be several times faster or slower depending on how the audio is handed to it and how the cores are shared. This page holds what the study measured about that, and ends with the load test of the default configuration.

The conditions are those of the [Overview of the study](page:studies/overview): a workstation with an Intel Core i9-14900KF processor and no graphics card, and the model in a container of 20 cores and 8 GB without swap. Speed is written `×` and reads as hours of audio transcribed per hour of clock. Memory is the resident memory of the process, sampled every 0.2 seconds.

## The terms

| Term | Meaning |
|---|---|
| Piece | A stretch of speech of at most 28 seconds, cut by a voice detector. The service calls it a region |
| Batch | Several pieces given to the model together, so that it works on them in one pass |
| Padding | Silence added to the short pieces of a batch so that all of them have the length of the longest |
| Thread | One line of work on one core of the processor |
| Transcription at once | One recording being transcribed while others are. The engine of the service calls the place each one takes a slot |
| N × M | N transcriptions at once with M threads each |

## Batches do not change the text

Cohere Transcribe 2.0 nano was run with one piece at a time, with batches of 4 and with batches of 8. The *word error rate* (WER), the share of words written wrong against a human transcript, is the mean of five languages on five-minute recordings of read speech. Speed and memory are those of one transcription on 8 threads.

| Pieces per batch | WER | Speed | Peak memory |
|---|---|---|---|
| 1 | 3.38 % | 15.5× | 3.6 GB |
| 4 | 3.38 % | 22.3× | 3.9 GB |
| 8 | 3.38 % | 23.7× | 4.8 GB |

The text is the same in the three cases. Batches of 4 are 44 % faster than one piece at a time. Batches of 8 add little speed and almost 1 GB of memory.

## Sorting the pieces by length

In a batch, PyTorch brings every piece to the length of the longest one with padding, and the model spends time on that padding. When the pieces are sorted by length before they are put in batches, each batch holds pieces of similar length and most of the padding disappears. The text does not change: every piece is still transcribed on its own.

| Measurement | Batches of 4 | Batches of 4, sorted | Batches of 8 | Batches of 8, sorted |
|---|---|---|---|---|
| One transcription, 8 threads, five-minute recordings | 22.3× | 31.8× | 23.7× | 33.3× |
| Peak memory in that run | 3.9 GB | 4.2 GB | 4.8 GB | 4.6 GB |
| One recording of one hour | 13.8× | 30.9× | Not measured | 36.6× |
| The queue of ten real recordings, 3 × 6 | 30.9× | 38.8× | Not measured | 46.1× |
| Sampled memory in that queue | 5.1 GB | 5.0 GB | Not measured | 6.5 GB |

Sorting gives between 26 % and 124 % more speed, with the same text and about the same memory. The gain is largest on the recording of one hour.

The engine of the service sorts the regions of each window by length before it puts them in batches.

## Threads for one transcription

One transcription was run with 4, 8, 12 and 20 threads. Each run transcribed about five minutes of audio.

| Model and settings | 4 threads | 8 threads | 12 threads | 20 threads |
|---|---|---|---|---|
| Cohere Transcribe 2.0 nano, batches of 4 sorted | 22.0× | 31.8× | 20.5× | 17.7× |
| Cohere Transcribe 2.0 nano, batches of 8 sorted | 23.4× | 31.8× | 25.3× | 24.7× |
| Cohere Transcribe 2.0 nano, batches of 4 | 11.3× | 15.7× | 11.0× | 10.5× |
| Whisper large-v3 turbo, batches of 8, beam 1 | 5.3× | 6.9× | 6.2× | 5.8× |
| Parakeet-TDT 0.6B v3, 32-bit weights | 11.3× | 13.5× | 13.7× | 11.4× |

Cohere Transcribe and Whisper large-v3 turbo are fastest with 8 threads, and slower with 12 or 20. Parakeet gains nothing after 8 threads: 13.5× with 8 and 13.7× with 12. With PyTorch the extra threads are not even used: the sorted batches of 4 keep 4.5 cores busy with 12 threads and 5.3 with 20.

The conclusion of the study is that cores are better spent on more transcriptions at once than on more threads for each one.

## Several transcriptions at once

The 20 cores were then shared between several transcriptions: 2 × 10, 3 × 6, 4 × 5 and 5 × 4. The table holds every run, with the runs of one transcription of the previous section.

How to read it:

- Each transcription was given about five minutes of audio. The seconds of clock multiplied by the speed give about 300 seconds of audio per transcription.
- *One shared copy of the model* says whether all the transcriptions work in one process with the model loaded once. Where it says no, each transcription has its own process and its own copy.
- *Hours of audio per hour* adds up all the transcriptions of the run.
- A run that did not fit in the 8 GB of the container has no figures. For some of them the memory reached before the process was stopped is given.

| Model and settings | Transcriptions × threads | One shared copy of the model | Hours of audio per hour | Cores used | Peak memory (MB) | Peak memory | Seconds of clock | Run |
|---|---|---|---|---|---|---|---|---|
| Cohere Transcribe 2.0 nano · PyTorch fp32, batches of 4 | 1 × 4 | yes | 11.3× | 3.9 | 4014 | 3.9 GB | 26.4 | ran |
| Cohere Transcribe 2.0 nano · PyTorch fp32, batches of 4 | 1 × 8 | yes | 15.7× | 7.7 | 3875 | 3.8 GB | 19.1 | ran |
| Cohere Transcribe 2.0 nano · PyTorch fp32, batches of 4 | 1 × 12 | yes | 11.0× | 4.8 | 4081 | 4.0 GB | 27.2 | ran |
| Cohere Transcribe 2.0 nano · PyTorch fp32, batches of 4 | 1 × 20 | yes | 10.5× | 5.6 | 4034 | 3.9 GB | 28.5 | ran |
| Cohere Transcribe 2.0 nano · PyTorch fp32, batches of 4 | 2 × 10 | yes | 20.5× | 8.4 | 4567 | 4.5 GB | 29.2 | ran |
| Cohere Transcribe 2.0 nano · PyTorch fp32, batches of 4 | 3 × 6 | yes | 23.0× | 8.8 | 5057 | 4.9 GB | 39.1 | ran |
| Cohere Transcribe 2.0 nano · PyTorch fp32, batches of 4 | 4 × 5 | yes | 23.6× | 9.7 | 5857 | 5.7 GB | 50.8 | ran |
| Cohere Transcribe 2.0 nano · PyTorch fp32, batches of 4 | 5 × 4 | yes | 22.7× | 17.2 | 6370 | 6.2 GB | 66.0 | ran |
| Cohere Transcribe 2.0 nano · PyTorch fp32, batches of 8 sorted by length | 1 × 4 | yes | 23.4× | 3.9 | 4459 | 4.4 GB | 12.8 | ran |
| Cohere Transcribe 2.0 nano · PyTorch fp32, batches of 8 sorted by length | 1 × 8 | yes | 31.8× | 7.5 | 4245 | 4.1 GB | 9.4 | ran |
| Cohere Transcribe 2.0 nano · PyTorch fp32, batches of 8 sorted by length | 1 × 12 | yes | 25.3× | 5.2 | 4021 | 3.9 GB | 11.8 | ran |
| Cohere Transcribe 2.0 nano · PyTorch fp32, batches of 8 sorted by length | 1 × 20 | yes | 24.7× | 6.7 | 4656 | 4.5 GB | 12.1 | ran |
| Cohere Transcribe 2.0 nano · PyTorch fp32, batches of 8 sorted by length | 2 × 10 | yes | 37.2× | 9.3 | 5496 | 5.4 GB | 16.1 | ran |
| Cohere Transcribe 2.0 nano · PyTorch fp32, batches of 8 sorted by length | 3 × 6 | yes | 43.3× | 10.5 | 6498 | 6.3 GB | 20.8 | ran |
| Cohere Transcribe 2.0 nano · PyTorch fp32, batches of 8 sorted by length | 4 × 5 | — | — | — | — | — | — | not run: out of memory |
| Cohere Transcribe 2.0 nano · PyTorch fp32, batches of 8 sorted by length | 5 × 4 | — | — | — | — | — | — | not run: out of memory |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF bf16 | 1 × 4 | no | 10.5× | 3.9 | 1429 | 1.4 GB | 28.7 | ran |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF bf16 | 1 × 8 | no | 16.0× | 7.7 | 1430 | 1.4 GB | 18.8 | ran |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF bf16 | 1 × 12 | no | 17.8× | 11.5 | 1427 | 1.4 GB | 16.9 | ran |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF bf16 | 1 × 20 | no | 20.0× | 19.1 | 1429 | 1.4 GB | 15.0 | ran |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF bf16 | 2 × 10 | no | 24.9× | 18.7 | 2770 | 2.7 GB | 24.1 | ran |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF bf16 | 3 × 6 | no | 24.3× | 16.7 | 4094 | 4.0 GB | 37.0 | ran |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF bf16 | 4 × 5 | no | 27.0× | 18.3 | 5421 | 5.3 GB | 44.4 | ran |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF bf16 | 5 × 4 | no | 27.6× | 18.3 | 6734 | 6.6 GB | 54.4 | ran |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF q8 | 1 × 4 | no | 12.8× | 3.9 | 1033 | 1.0 GB | 23.5 | ran |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF q8 | 1 × 8 | no | 17.9× | 7.8 | 1033 | 1.0 GB | 16.8 | ran |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF q8 | 1 × 12 | no | 13.3× | 11.6 | 1033 | 1.0 GB | 22.5 | ran |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF q8 | 1 × 20 | no | 19.0× | 19.2 | 1034 | 1.0 GB | 15.8 | ran |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF q8 | 2 × 10 | no | 21.9× | 19.1 | 1976 | 1.9 GB | 27.4 | ran |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF q8 | 3 × 6 | no | 21.9× | 16.9 | 2905 | 2.8 GB | 41.2 | ran |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF q8 | 4 × 5 | no | 24.9× | 18.5 | 3842 | 3.8 GB | 48.2 | ran |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF q8 | 5 × 4 | no | 26.7× | 18.6 | 4751 | 4.6 GB | 56.2 | ran |
| Cohere Transcribe 2.0 nano · PyTorch fp32, fixed 30 s pieces, no voice detector | 1 × 4 | yes | 24.1× | 4.0 | 4657 | 4.5 GB | 12.5 | ran |
| Cohere Transcribe 2.0 nano · PyTorch fp32, fixed 30 s pieces, no voice detector | 1 × 8 | yes | 28.4× | 7.9 | 4190 | 4.1 GB | 10.6 | ran |
| Cohere Transcribe 2.0 nano · PyTorch fp32, fixed 30 s pieces, no voice detector | 1 × 12 | yes | 24.8× | 5.4 | 3996 | 3.9 GB | 12.1 | ran |
| Cohere Transcribe 2.0 nano · PyTorch fp32, fixed 30 s pieces, no voice detector | 1 × 20 | yes | 23.3× | 6.7 | 4276 | 4.2 GB | 12.9 | ran |
| Cohere Transcribe 2.0 nano · PyTorch fp32, fixed 30 s pieces, no voice detector | 2 × 10 | yes | 37.2× | 9.6 | 5943 | 5.8 GB | 16.1 | ran |
| Cohere Transcribe 2.0 nano · PyTorch fp32, fixed 30 s pieces, no voice detector | 3 × 6 | yes | 41.5× | 10.4 | 6749 | 6.6 GB | 21.7 | ran |
| Cohere Transcribe 2.0 nano · PyTorch fp32, fixed 30 s pieces, no voice detector | 4 × 5 | — | — | — | — | — | — | not run: out of memory |
| Cohere Transcribe 2.0 nano · PyTorch fp32, fixed 30 s pieces, no voice detector | 5 × 4 | — | — | — | — | — | — | not run: out of memory |
| Cohere Transcribe 2.0 nano · Rust + libtorch, voice segments | 1 × 4 | no | 18.4× | 3.9 | 3413 | 3.3 GB | 16.3 | ran |
| Cohere Transcribe 2.0 nano · Rust + libtorch, voice segments | 1 × 8 | no | 21.4× | 7.7 | 3291 | 3.2 GB | 14.0 | ran |
| Cohere Transcribe 2.0 nano · Rust + libtorch, voice segments | 1 × 12 | no | 8.8× | 3.5 | 3385 | 3.3 GB | 34.0 | ran |
| Cohere Transcribe 2.0 nano · Rust + libtorch, voice segments | 1 × 20 | no | 7.7× | 3.6 | 3391 | 3.3 GB | 39.0 | ran |
| Cohere Transcribe 2.0 nano · Rust + libtorch, voice segments | 2 × 10 | no | 27.8× | 18.9 | 6577 | 6.4 GB | 21.6 | ran |
| Cohere Transcribe 2.0 nano · Rust + libtorch, voice segments | 3 × 6 | — | — | — | 8023 | 7.8 GB | — | not run: the server process was killed (exit -9) |
| Cohere Transcribe 2.0 nano · Rust + libtorch, voice segments | 4 × 5 | no | — | — | 7777 | 7.6 GB | — | not run: out of memory, the server process was killed |
| Cohere Transcribe 2.0 nano · Rust + libtorch, voice segments | 5 × 4 | no | — | — | 6881 | 6.7 GB | — | not run: out of memory, the server process was killed |
| Cohere Transcribe 2.0 nano · Rust + libtorch, own segmentation | 1 × 4 | no | 28.4× | 3.9 | 3573 | 3.5 GB | 10.6 | ran |
| Cohere Transcribe 2.0 nano · Rust + libtorch, own segmentation | 1 × 8 | no | 38.9× | 7.9 | 3553 | 3.5 GB | 7.7 | ran |
| Cohere Transcribe 2.0 nano · Rust + libtorch, own segmentation | 1 × 12 | no | 34.9× | 11.8 | 3557 | 3.5 GB | 8.6 | ran |
| Cohere Transcribe 2.0 nano · Rust + libtorch, own segmentation | 1 × 20 | no | 39.4× | 15.7 | 3562 | 3.5 GB | 7.6 | ran |
| Cohere Transcribe 2.0 nano · Rust + libtorch, own segmentation | 2 × 10 | no | 47.9× | 19.5 | 7038 | 6.9 GB | 12.5 | ran |
| Cohere Transcribe 2.0 nano · Rust + libtorch, own segmentation | 3 × 6 | no | — | — | 8171 | 8.0 GB | — | not run: out of memory, the server process was killed |
| Cohere Transcribe 2.0 nano · Rust + libtorch, own segmentation | 4 × 5 | — | — | — | 7381 | 7.2 GB | — | not run: the server process was killed (exit -9) |
| Cohere Transcribe 2.0 nano · Rust + libtorch, own segmentation | 5 × 4 | no | — | — | 8576 | 8.4 GB | — | not run: out of memory, the server process was killed |
| Cohere Transcribe 2.0 nano · Rust + libtorch, 5-minute windows | 1 × 4 | no | 30.3× | 4.0 | 3559 | 3.5 GB | 9.9 | ran |
| Cohere Transcribe 2.0 nano · Rust + libtorch, 5-minute windows | 1 × 8 | no | 39.7× | 7.9 | 3566 | 3.5 GB | 7.5 | ran |
| Cohere Transcribe 2.0 nano · Rust + libtorch, 5-minute windows | 1 × 12 | no | 34.4× | 11.8 | 3497 | 3.4 GB | 8.7 | ran |
| Cohere Transcribe 2.0 nano · Rust + libtorch, 5-minute windows | 1 × 20 | no | 38.5× | 15.7 | 3538 | 3.5 GB | 7.8 | ran |
| Cohere Transcribe 2.0 nano · Rust + libtorch, 5-minute windows | 2 × 10 | no | 47.0× | 19.2 | 7064 | 6.9 GB | 12.8 | ran |
| Cohere Transcribe 2.0 nano · Rust + libtorch, 5-minute windows | 3 × 6 | no | — | — | 8418 | 8.2 GB | — | not run: out of memory, the server process was killed |
| Cohere Transcribe 2.0 nano · Rust + libtorch, 5-minute windows | 4 × 5 | no | — | — | 7512 | 7.3 GB | — | not run: out of memory, the server process was killed |
| Cohere Transcribe 2.0 nano · Rust + libtorch, 5-minute windows | 5 × 4 | no | — | — | 7720 | 7.5 GB | — | not run: out of memory, the server process was killed |
| Cohere Transcribe 2.0 nano · PyTorch fp32, batches of 4 sorted by length | 1 × 4 | yes | 22.0× | 3.8 | 3879 | 3.8 GB | 13.6 | ran |
| Cohere Transcribe 2.0 nano · PyTorch fp32, batches of 4 sorted by length | 1 × 8 | yes | 31.8× | 7.6 | 3440 | 3.4 GB | 9.4 | ran |
| Cohere Transcribe 2.0 nano · PyTorch fp32, batches of 4 sorted by length | 1 × 12 | yes | 20.5× | 4.5 | 3427 | 3.3 GB | 14.6 | ran |
| Cohere Transcribe 2.0 nano · PyTorch fp32, batches of 4 sorted by length | 1 × 20 | yes | 17.7× | 5.3 | 3791 | 3.7 GB | 16.9 | ran |
| Cohere Transcribe 2.0 nano · PyTorch fp32, batches of 4 sorted by length | 2 × 10 | yes | 32.6× | 8.1 | 4198 | 4.1 GB | 18.4 | ran |
| Cohere Transcribe 2.0 nano · PyTorch fp32, batches of 4 sorted by length | 3 × 6 | yes | 38.6× | 9.1 | 4576 | 4.5 GB | 23.3 | ran |
| Cohere Transcribe 2.0 nano · PyTorch fp32, batches of 4 sorted by length | 4 × 5 | yes | 38.9× | 9.4 | 6045 | 5.9 GB | 30.8 | ran |
| Cohere Transcribe 2.0 nano · PyTorch fp32, batches of 4 sorted by length | 5 × 4 | yes | 26.1× | 17.2 | 6635 | 6.5 GB | 57.4 | ran |
| Whisper large-v3-turbo · faster-whisper int8, batches of 8, beam 1 | 1 × 4 | yes | 5.3× | 3.8 | 3666 | 3.6 GB | 56.2 | ran |
| Whisper large-v3-turbo · faster-whisper int8, batches of 8, beam 1 | 1 × 8 | yes | 6.9× | 7.0 | 3670 | 3.6 GB | 43.6 | ran |
| Whisper large-v3-turbo · faster-whisper int8, batches of 8, beam 1 | 1 × 12 | yes | 6.2× | 5.9 | 3670 | 3.6 GB | 48.6 | ran |
| Whisper large-v3-turbo · faster-whisper int8, batches of 8, beam 1 | 1 × 20 | yes | 5.8× | 6.7 | 3657 | 3.6 GB | 52.2 | ran |
| Whisper large-v3-turbo · faster-whisper int8, batches of 8, beam 1 | 2 × 10 | yes | 9.3× | 10.8 | 5504 | 5.4 GB | 64.2 | ran |
| Whisper large-v3-turbo · faster-whisper int8, batches of 8, beam 1 | 3 × 6 | yes | 10.3× | 10.9 | 7350 | 7.2 GB | 87.8 | ran |
| Whisper large-v3-turbo · faster-whisper int8, batches of 8, beam 1 | 4 × 5 | — | — | — | — | — | — | not run: out of memory |
| Whisper large-v3-turbo · faster-whisper int8, batches of 8, beam 1 | 5 × 4 | — | — | — | — | — | — | not run: out of memory |
| Parakeet-TDT 0.6B v3 · ONNX fp32 | 1 × 4 | no | 11.3× | 5.0 | 3201 | 3.1 GB | 26.7 | ran |
| Parakeet-TDT 0.6B v3 · ONNX fp32 | 1 × 8 | no | 13.5× | 10.0 | 3202 | 3.1 GB | 22.2 | ran |
| Parakeet-TDT 0.6B v3 · ONNX fp32 | 1 × 12 | no | 13.7× | 14.5 | 3202 | 3.1 GB | 22.0 | ran |
| Parakeet-TDT 0.6B v3 · ONNX fp32 | 1 × 20 | no | 11.4× | 19.9 | 3211 | 3.1 GB | 26.3 | ran |
| Parakeet-TDT 0.6B v3 · ONNX fp32 | 2 × 10 | no | 16.9× | 19.2 | 6244 | 6.1 GB | 35.5 | ran |
| Parakeet-TDT 0.6B v3 · ONNX fp32 | 3 × 6 | — | — | — | — | — | — | not run: out of memory |
| Parakeet-TDT 0.6B v3 · ONNX fp32 | 4 × 5 | — | — | — | — | — | — | not run: out of memory |
| Parakeet-TDT 0.6B v3 · ONNX fp32 | 5 × 4 | — | — | — | — | — | — | not run: out of memory |

> [!NOTE]
> The speeds of this table were measured on other audio than those of the speed table of [Speech models](page:studies/speech-models#speed-and-memory), and the two do not always agree. Unsorted batches of 4 with one transcription on 8 threads give 15.7× here and 22.3× there.

What the table shows for Cohere Transcribe in sorted batches of 4:

| Split | Hours of audio per hour | Peak memory | Cores used |
|---|---|---|---|
| 1 × 8 | 31.8× | 3.4 GB | 7.6 |
| 2 × 10 | 32.6× | 4.1 GB | 8.1 |
| 3 × 6 | 38.6× | 4.5 GB | 9.1 |
| 4 × 5 | 38.9× | 5.9 GB | 9.4 |
| 5 × 4 | 26.1× | 6.5 GB | 17.2 |

- Three at once with 6 threads is where the speed stops growing. Four at once give the same speed with 1.4 GB more.
- Five at once are slower than three and use almost twice the cores.
- Sorted batches of 8 reach 43.3× with three at once, at 6.3 GB. Four at once no longer fit in 8 GB.

And for the other models and runtimes:

- **Whisper large-v3 turbo** reaches 10.3× with three at once, at 7.2 GB. Four do not fit.
- **Parakeet** loads one copy of the model per transcription: two at once take 6.1 GB and give 16.9×; three do not fit.
- **The Rust runtime** also loads one copy per transcription. Two at once give 47.0× to 47.9× with the fast ways of cutting, at about 6.9 GB; three do not fit.
- **llama.cpp** takes about 1.0 GB per transcription at 8 bits. Five at once give 26.7× with 4.6 GB, and keep more than 18 cores busy.

## A recording of one hour

A recording of one hour, in Spanish and with a human transcript, was transcribed whole to see whether errors, speed or memory change with the length.

| Model and settings | WER of the whole hour | Speed | Peak memory (MB) | Peak memory |
|---|---|---|---|---|
| Cohere Transcribe 2.0 nano · PyTorch fp32, batches of 4 | 3.3 % | 13.8× | 4504 | 4.4 GB |
| Cohere Transcribe 2.0 nano · PyTorch fp32, batches of 8 sorted by length | 3.3 % | 36.6× | 5145 | 5.0 GB |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF bf16 | 3.3 % | 16.4× | 2347 | 2.3 GB |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF q4 + encoder q8 | 3.4 % | 21.2× | 1948 | 1.9 GB |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF q8 | 3.4 % | 16.4× | 1946 | 1.9 GB |
| Cohere Transcribe 2.0 nano · PyTorch fp32, fixed 30 s pieces, no voice detector | 3.4 % | 33.8× | 5413 | 5.3 GB |
| Cohere Transcribe 2.0 nano · Rust + libtorch, voice segments | 3.3 % | 8.5× | 4199 | 4.1 GB |
| Cohere Transcribe 2.0 nano · Rust + libtorch, own segmentation | 3.5 % | 37.5× | 7743 | 7.6 GB |
| Cohere Transcribe 2.0 nano · Rust + libtorch, 5-minute windows | 3.3 % | 37.5× | 5154 | 5.0 GB |
| Cohere Transcribe 2.0 nano · PyTorch fp32, batches of 4 sorted by length | 3.3 % | 30.9× | 4163 | 4.1 GB |
| Whisper large-v3-turbo · faster-whisper int8, batches of 8, beam 1 | 4.3 % | 8.0× | 4410 | 4.3 GB |
| Parakeet-TDT 0.6B v3 · ONNX fp32 | 6.5 % | 17.4× | 4292 | 4.2 GB |

The WER of the whole hour is 3.3 % for Cohere Transcribe with PyTorch, however it is batched. Speed and memory do change:

- Unsorted batches of 4 fall to 13.8×. Sorted, they keep 30.9× with 4.1 GB.
- The Rust runtime with its own segmentation handles the whole recording as one batch and reaches 7.6 GB, next to the limit.
- Whisper large-v3 turbo stays at 4.3 % and 8.0×; Parakeet rises to 6.5 %.

The next table gives the WER of each stretch of five minutes of the hour, to see whether a model gets worse as the recording goes on.

| Model and settings | 0–5 min | 5–10 min | 10–15 min | 15–20 min | 20–25 min | 25–30 min | 30–35 min | 35–40 min | 40–45 min | 45–50 min | 50–55 min | 55–60 min |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Cohere Transcribe 2.0 nano · PyTorch fp32, batches of 4 | 4.6 % | 3.9 % | 3.6 % | 4.1 % | 3.0 % | 3.8 % | 1.8 % | 1.2 % | 4.5 % | 3.6 % | 3.2 % | 2.6 % |
| Cohere Transcribe 2.0 nano · PyTorch fp32, batches of 8 sorted by length | 4.6 % | 3.9 % | 3.6 % | 4.1 % | 3.0 % | 3.8 % | 1.8 % | 1.2 % | 4.5 % | 3.6 % | 3.2 % | 2.6 % |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF bf16 | 4.7 % | 3.9 % | 3.2 % | 4.0 % | 3.1 % | 4.1 % | 2.1 % | 0.9 % | 4.5 % | 3.6 % | 3.2 % | 3.0 % |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF q4 + encoder q8 | 4.1 % | 4.3 % | 3.5 % | 4.4 % | 2.7 % | 4.0 % | 2.7 % | 1.0 % | 4.5 % | 3.7 % | 3.3 % | 2.7 % |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF q8 | 4.7 % | 3.9 % | 2.9 % | 4.3 % | 3.3 % | 4.0 % | 2.2 % | 1.2 % | 4.4 % | 3.9 % | 3.8 % | 2.6 % |
| Cohere Transcribe 2.0 nano · PyTorch fp32, fixed 30 s pieces, no voice detector | 4.9 % | 3.7 % | 3.2 % | 4.3 % | 3.0 % | 3.7 % | 1.6 % | 1.7 % | 4.3 % | 4.0 % | 3.7 % | 2.7 % |
| Cohere Transcribe 2.0 nano · Rust + libtorch, voice segments | 4.6 % | 3.9 % | 3.6 % | 4.1 % | 3.0 % | 3.8 % | 1.8 % | 1.2 % | 4.5 % | 3.6 % | 3.2 % | 2.6 % |
| Cohere Transcribe 2.0 nano · Rust + libtorch, own segmentation | 4.6 % | 4.0 % | 3.3 % | 4.1 % | 3.0 % | 3.8 % | 2.1 % | 1.9 % | 4.9 % | 3.8 % | 3.3 % | 3.8 % |
| Cohere Transcribe 2.0 nano · Rust + libtorch, 5-minute windows | 4.6 % | 3.3 % | 3.2 % | 4.4 % | 2.8 % | 4.0 % | 2.0 % | 1.7 % | 3.9 % | 3.8 % | 3.3 % | 3.1 % |
| Cohere Transcribe 2.0 nano · PyTorch fp32, batches of 4 sorted by length | 4.6 % | 3.9 % | 3.6 % | 4.1 % | 3.0 % | 3.8 % | 1.8 % | 1.2 % | 4.5 % | 3.6 % | 3.2 % | 2.6 % |
| Whisper large-v3-turbo · faster-whisper int8, batches of 8, beam 1 | 4.1 % | 5.7 % | 3.2 % | 4.1 % | 3.4 % | 4.6 % | 2.8 % | 1.6 % | 6.2 % | 4.7 % | 5.0 % | 5.3 % |
| Parakeet-TDT 0.6B v3 · ONNX fp32 | 6.2 % | 5.7 % | 4.6 % | 7.0 % | 4.5 % | 5.0 % | 2.6 % | 2.3 % | 4.4 % | 16.3 % | 4.8 % | 12.3 % |

Cohere Transcribe does not degrade along the hour: its windows go from 1.2 % to 4.6 % with no trend. Parakeet has two windows above 12 %.

## The load test

The last test is the closest to real work. The ten real recordings of lessons, about 4.3 hours of audio in five languages, were put in one queue on the 20 cores of the transcription. At the same time another CPU-heavy model ran in its own container of 8 cores and kept working without pause, so that the machine was as busy as it would be in use.

These recordings have no human transcript, so this test measures speed and memory, not errors.

| Configuration | Transcriptions × threads | Hours of audio per hour | Time for the queue | Memory of the transcription | Cores busy | Speed of the other workload | Memory of the other workload | Total with a reserve of 1.5 GB |
|---|---|---|---|---|---|---|---|---|
| Cohere Transcribe 2.0 nano, PyTorch, batches of 4 sorted | 3 × 6 | 38.8× | 6.6 minutes | 5.0 GB | 9.0 | 200 words per second | 2.0 GB | 8.5 GB |
| Cohere Transcribe 2.0 nano, PyTorch, batches of 8 sorted | 3 × 6 | 46.1× | 5.5 minutes | 6.5 GB | 10.5 | 186 words per second | 2.1 GB | 10.1 GB |
| Cohere Transcribe 2.0 nano, PyTorch, batches of 4 | 3 × 6 | 30.9× | 8.3 minutes | 5.1 GB | 9.2 | 228 words per second | 2.2 GB | 8.8 GB |
| Cohere Transcribe 2.0 nano, Rust, 5-minute windows | 1 × 8 | 25.8× | 9.9 minutes | 4.9 GB | 4.9 | 230 words per second | 2.1 GB | 8.5 GB |
| Cohere Transcribe 2.0 nano, llama.cpp, 8 bits | 5 × 4 | 24.8× | 10.3 minutes | 6.7 GB | 17.7 | 124 words per second | 2.1 GB | 10.3 GB |
| Cohere Transcribe 2.0 nano, Rust, 5-minute windows | 1 × 20 | 20.4× | 12.5 minutes | 4.9 GB | 5.3 | 253 words per second | 2.0 GB | 8.4 GB |

The memory figures are sampled ones. The last column adds the memory of the transcription, the memory of the other workload and 1.5 GB kept for the rest of a deployment; the machine the study planned for has 12 GB.

What the test shows:

- **Sorted batches of 4, three at once with 6 threads**, transcribe 38.8 hours of audio per hour: the queue of 4.3 hours takes 6.6 minutes. One hour of audio costs 60 / 38.8 = 1.55 minutes of machine.
- **Sorted batches of 8** are 19 % faster, at 6.5 GB sampled. The study saw real peaks of 6.4 GB where the samples say 5.0 GB, so this configuration is too close to the limit of 8 GB.
- **Without sorting**, the same configuration gives 30.9×.
- **The Rust runtime** gives 25.8× with its one process of 8 threads, and less with 20 threads.
- **llama.cpp** needs five processes and almost all the cores to reach 24.8×, and slows the other workload beside it to 124 words per second.

## What the service takes from this

| Finding | In the service |
|---|---|
| Pieces of at most 28 seconds, cut by voice | `REGION_MAX_SECONDS`, 28 by default |
| Batches sorted by length | The engine sorts the regions of each window by length before it batches them |
| Few threads per transcription | When it plans by itself, the engine gives each slot at most 4 threads |
| Several at once in one process, with one copy of the model | The slots of the engine share the models loaded |
| 3 × 6 with batches of 4 in 20 cores and 8 GB | `ENGINE_SLOTS=3`, `ENGINE_THREADS_PER_SLOT=6`, `ENGINE_BATCH_SIZE=4` |

By default the engine works out its own plan from the cores and the memory of its container, and that plan is not the operating point of the study. In a container of 20 cores and 8 GiB with the default model, the plan is 5 slots of 4 threads with batches of 8. In the study, the split of 5 × 4 gave 26.1× with sorted batches of 4, less than 3 × 6, and did not fit in 8 GB with sorted batches of 8. The test program of the study is not the engine of the service, so those figures do not say how the engine behaves with its own plan; they are a reason to measure it, or to set the three values by hand. To run the exact point of the study see [Reproducing the study's operating point](page:guides/deployment-and-sizing#reproducing-the-studys-operating-point); for how the engine plans see [Windows and capacity](page:concepts/windows-and-capacity#how-the-engine-plans-its-capacity).
