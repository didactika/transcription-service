---
title: Overview of the study
summary: Why the study behind the defaults of the service was made, the machine and the recordings it used, what each of its numbers means, its limits and a summary of its results.
order: 10
---

The default model of the service, the way it batches the audio, the way it tells languages and the absence of any audio cleaning were not chosen by intuition. They come from one study that compared speech models on processors, without a graphics card. This section presents that study: what was measured, how, every figure it produced and the configuration the service uses by default as a result.

This page explains the conditions and the vocabulary that the other pages of the section use.

## Why the study was made

The service has to run on machines without a graphics card and with a fixed amount of memory. A model that is accurate but slow, or fast but too large, does not serve. The study set out to answer five questions:

| Question | Page |
|---|---|
| Which speech model writes the fewest wrong words in the time and memory available | [Speech models](page:studies/speech-models) |
| How the audio should be given to the model, and how many transcriptions should run at once | [Batching and parallelism](page:studies/batching-and-parallelism) |
| How to tell the language of a recording that arrives without one | [Language identification](page:studies/language-identification) |
| Whether cleaning the audio before transcribing it lowers the errors | [Audio cleaning](page:studies/audio-cleaning) |
| What configuration follows from all of it, and what it costs | [Recommended configuration](page:studies/recommended-configuration) |

The study had a starting point to compare against, called the *reference setup* on these pages: the Whisper medium model run with the `faster-whisper` library, 8-bit weights, a beam of 5 and one piece of audio at a time. It is the configuration that was in use before the study.

## The machine

| Item | Value |
|---|---|
| Processor | Intel Core i9-14900KF, 32 threads |
| Memory | 64 GB |
| Graphics card | None used |
| System | Docker on WSL2 |
| Container of the transcription | 20 cores and 8 GB, without swap |
| Container of another workload that ran at the same time | 8 cores and 4 GB, without swap |
| Cores left free | 2 |
| Memory kept apart for the rest of a deployment | 1.5 GB |

The limits of the containers are not those of the test machine. They are those of the machine the study planned for: 30 cores, 12 GB of memory and no graphics card. Every model ran inside the container of 20 cores and 8 GB, so a model that needs more than 8 GB did not run.

The second container matters only on one page. Another CPU-heavy model ran in it during the load test, to see how the transcription behaves when the machine is also busy with other work. That workload is not part of this service and its results are not presented here.

## The recordings

The study used two kinds of recordings: real ones, without a human transcript, and public ones that come with a transcript written by a person.

| Set | Files | Total length | Languages | Human transcript | Used for |
|---|---|---|---|---|---|
| Real recordings of lessons, full length | 10 | 15,359.3 s (about 4.3 hours) | Spanish, Portuguese, French, Italian and English, two each | No | The load test, and a comparison between models |
| Excerpts of 2 and 5 minutes cut from those ten recordings | 20 | 2 and 5 minutes each | The same five | No | The probe, and a comparison between models |
| Read speech in several languages, five minutes per language (from the public FLEURS data set) | 6 | 1,846.3 s (30.8 minutes) | German, English, Spanish, French, Italian and Portuguese | Yes | The word error rate, the sentences skipped, punctuation and capitals |
| Read speech in Spanish, clean and with noise, music or other voices mixed in (from the public MLS data set) | 6 | 1,843.4 s (30.7 minutes) | Spanish | Yes | Robustness to noise, and audio cleaning |
| Speech with long silences, music and applause | 1 | 604.8 s (10.1 minutes), of which 2 minutes 55 seconds without speech | Spanish | Yes, with the stretches without speech marked | Invented text, and subtitle timing |
| One continuous hour | 1 | 3,618.9 s (60.3 minutes) | Spanish | Yes | Long recordings |
| A recording that changes language | 1 | 617.5 s (10.3 minutes) | German, English, Spanish, French, Italian and Portuguese | Yes | Language identification |

Some notes on the table:

- Of the ten real recordings, the two in English last about 10 and 8 minutes. The other eight last between 26 and 35 minutes.
- The real recordings are copies at low resolution. Their audio is more compressed than the audio the service receives in normal use.
- The noisy files are the clean Spanish recording with noise, music or a murmur of other voices (*babble*) added 10 dB below the speech. Versions at 5 dB and 20 dB were also prepared; they are not in the tables of the study.
- Every model received the same audio: one channel at 16 kHz, extracted once with ffmpeg.

> [!IMPORTANT]
> The word error rates of this section were measured on the five-minute recordings of read speech, which have a human transcript. They were not measured on the ten real recordings, which have none. Read speech is cleaner than a recorded lesson, so the error on real lessons can be higher than the figures given here.

## How each model was run

| Condition | Value |
|---|---|
| Processes | Each model alone, in its own process, with the model loaded once |
| Threads | 8 for one transcription, unless a table says otherwise |
| Weights | 8-bit whole numbers (*int8*) where the runtime offers them |
| Whisper | A beam of 5, unless a row says otherwise |
| Word times | Asked from every model that gives them |
| Language | Each model was told the true language of the recording. Telling the language was measured apart |
| Load time | Measured apart from the transcription |

Two terms of the table:

- The *beam* is the number of alternative texts a model keeps open while it writes. A beam of 1 keeps only the most likely one at each step.
- *int8* means the weights of the model are stored as 8-bit whole numbers instead of 32-bit decimal numbers (*fp32* or *float32*). *bf16* is a 16-bit format in between.

### The probe

Before the full measurement, each model transcribed the first two-minute excerpt of a real recording. A model slower than 1.5 times real time in that *probe* was not tested further. Three models stopped there; see [Speech models](page:studies/speech-models#models-stopped-in-the-probe).

## What each number means

| Number | Unit | How the study computed it |
|---|---|---|
| Word error rate (WER) | % | Words substituted, deleted and inserted, divided by the words of the human transcript. Computed with the `jiwer` library on normalised text: lower case, numbers written as words, punctuation removed. Lower is better |
| WER, mean | % | The average of the WER of Spanish, Portuguese, French, Italian and English |
| 95 % interval | % | The confidence interval published with each mean WER. Two models whose intervals overlap cannot be told apart by this measure |
| Character error rate (CER) | % | The same computation on characters instead of words |
| Substituted, deleted, inserted | % of the words of the transcript | The three kinds of error that add up to the WER |
| Speed | `×` | Seconds of audio divided by seconds of clock. It reads as hours of audio transcribed per hour: at 10×, one hour of audio takes six minutes |
| Minutes per hour of audio | minutes | 60 divided by the speed |
| Peak memory | MB or GB | The highest resident memory of the process, sampled every 0.2 seconds. For a runtime that works as a server, the memory of all its processes. GB is MB divided by 1024 |
| Cores used | cores | Processor time divided by clock time |
| Model load | seconds | Time to load the model in memory |
| Punctuation F1 | % | How well the model places a sentence end or a pause after each word, counted only on the words it recognised correctly. *F1* combines the marks it places wrongly and those it misses in one figure; 100 % is perfect |
| Capitalisation F1 | % | The same for words written with a capital letter |
| Sentences skipped | of 125 | Sentences of the human transcript of which at least 80 % of the words are missing from the text of the model |
| Invented words | words | Words the model wrote inside the stretches where no one speaks |
| Repetition loops | count | Places where the same four words in a row are repeated three times |
| Subtitle timing, median | ms | For each subtitle start of the reference, the distance to the time the model gives to the same word. The median is the typical distance |
| Subtitle timing, 90th percentile | ms | The distance that nine starts of every ten do not exceed |
| Subtitle timing, constant offset | ms | The part of the distance that is the same everywhere, and can be corrected by shifting every start |
| Subtitle timing, 90th percentile after removing the offset | ms | The spread that remains once that shift is applied |

The real recordings have no human transcript, so no WER can be computed on them. The study compared the models on them only by how much the text of each one departs from the text of the others.

## Summary of the results

<img src="asset:study-speech-models-en.svg" alt="Word error rate, speed and peak memory of each speech model in its best measured setting" width="1082" height="424" />

*Each model in its best measured setting, on five minutes of read speech in each of five languages. The first row is the default of the service; the last, the setup in use before the study.*

The first table compares the configuration the study recommends with the reference setup. Both were measured with one transcription on 8 threads, in the container of 20 cores and 8 GB; the WER is the mean of the five languages on the five-minute recordings of read speech.

| | Reference setup | Recommended |
|---|---|---|
| Model | Whisper medium | Cohere Transcribe 2.0 nano |
| Runtime and settings | `faster-whisper`, int8, beam 5, one piece at a time | PyTorch, 32-bit weights, batches of 4 pieces sorted by length |
| WER, mean | 8.21 % | 3.38 % |
| 95 % interval | 5.7 % to 11.1 % | 2.6 % to 4.4 % |
| Speed | 4.5× | 31.8× |
| Minutes per hour of audio | 13.3 | 1.9 |
| Peak memory | 3,735 MB (3.6 GB) | 4,252 MB (4.2 GB) |
| Sentences skipped | 3 of 125 | 0 of 125 |
| Words deleted | 4.20 % | 0.57 % |

The second table gives the answer to each question, with the page that holds the figures.

| Question | Result | Default of the service | Page |
|---|---|---|---|
| Model | Of 39 combinations of model, runtime and settings, Cohere Transcribe 2.0 nano had the lowest WER, 3.38 %, and was among the fastest | Cohere Transcribe 2.0 nano is the default model | [Speech models](page:studies/speech-models) |
| Batching | Giving the pieces in batches does not change the text. Sorting them by length first raises the speed from 22.3× to 31.8× with one transcription on 8 threads | Pieces go to the model in batches, sorted by length | [Batching and parallelism](page:studies/batching-and-parallelism) |
| Threads | One transcription is faster with 8 threads (31.8×) than with 12 (20.5×) or 20 (17.7×) | Few threads per transcription, several transcriptions at once | [Batching and parallelism](page:studies/batching-and-parallelism) |
| Transcriptions at once | The ten real recordings in a queue, three at a time with 6 threads each: 38.8 hours of audio per hour with 5.0 GB sampled | Three at once with 6 threads each in 8 GB | [Batching and parallelism](page:studies/batching-and-parallelism) |
| Other runtimes for the same model | A Rust runtime and llama.cpp were slower in that queue (25.8× and 24.8×) and lose the language or the word times | Not used | [Speech models](page:studies/speech-models#other-runtimes-for-cohere-transcribe) |
| Language | Whisper tiny told the five languages apart on every clip of 10 seconds; the language marks of Cohere Transcribe agreed with it on the 22 test clips | The model's own marks; no second model | [Language identification](page:studies/language-identification) |
| Audio cleaning | None of six strategies lowers the error consistently, and one adds 12.6 minutes per hour of audio | No cleaning | [Audio cleaning](page:studies/audio-cleaning) |

## Limits of the study

- **Read speech.** The WER comes from read speech, cleaner than a lesson. It orders the models; it does not predict the error on a particular recording.
- **Five languages.** Only Spanish, Portuguese, French, Italian and English were measured. Nothing is known from the study about the other languages a model accepts.
- **Processors only.** No figure applies to a machine with a graphics card.
- **The test machine.** Its cores are faster than those of the machine the study planned for, and they are of two kinds. Absolute speeds will differ on another machine; the order between the models does not.
- **Sampled memory.** Memory was sampled every 0.2 seconds, so short peaks escape. Real peaks of 6.4 GB were seen with three transcriptions at once where the samples say 5.0 GB. The study does not recommend a configuration whose sampled memory is within 1.5 GB of the limit.
- **Noise.** Robustness and cleaning were measured in Spanish only, with noise 10 dB below the speech. Audio that is much more degraded could give a different result.
- **Small samples.** A five-minute clip holds about 780 words, so half a point of WER is about four words.
- **Compressed audio.** The real recordings were copies with more compressed audio than the originals.
