---
title: Check inside the engine
summary: How every model of the catalogue behaved inside the speech engine of this service, with real weights, from the audio to the timed words, with the words written wrong, the speed, the memory and the load time of each one.
order: 55
---

The study compared the models outside the service, each one in its own runtime. This page measures the same models through the speech engine of this service, the way it runs in a deployment: the engine image of version 1.0.0, its HTTP interface, its voice detector, its language identification and the batches it builds. It answers two questions the study does not: whether every model of the catalogue works from start to end inside the engine, and what speed and memory to expect from each one there.

<img src="asset:study-engine-validation-en.svg" alt="Word error rate, speed and memory in use of each model of the catalogue inside the engine" width="952" height="400" />

## How the check was made

| Item | What was used |
|---|---|
| Machine | The workstation of the study: Intel Core i9-14900KF, 64 GB, no graphics card. Each engine ran alone in a container limited to 8 cores and 10 GB |
| Engine settings | `ENGINE_SLOTS=1`, `ENGINE_THREADS_PER_SLOT=8`, `ENGINE_BATCH_SIZE=4`; every other variable at its default. Only `ENGINE_MODEL` changed from one run to the next |
| Weights | Fetched beforehand at the revision of the catalogue and read from a local volume, with no access to Hugging Face during the check |
| Recordings | The five recordings of read speech the study used for the word error rate, five minutes each in Spanish, English, French, Italian and Portuguese (public FLEURS data set), and the ten-minute recording that changes language among those five and German |
| Languages expected | `es`, `en`, `fr`, `it`, `pt` and `de` for every recording, so that the engine had to find the language of each region itself |
| Steps for each recording | `POST /engine/v1/media` to prepare it (read the audio, find the speech, tell the language of each region); `POST /engine/v1/media/{media_id}/windows` with every region, 40 regions per call; `DELETE /engine/v1/media/{media_id}` to release it |

The control plane was not part of the check: the calls went straight to the engine, the same calls the `worker` makes. What the control plane adds is measured in [Deployment and sizing](page:guides/deployment-and-sizing).

## What each column means

| Column | Meaning |
|---|---|
| Tells languages with | The model that told the language of each region. Cohere Transcribe does it itself; next to any other main model the engine loads Whisper tiny for it (see [Models](page:concepts/models)) |
| WER, mean of five languages | The *word error rate*: the share of words substituted, left out or added against the transcript written by a person, averaged over the five recordings of one language each. Here it is rough: the text is put in lower case and stripped of punctuation, but numbers are not written out, so a model that writes `21` where the transcript says *veintiuno* counts one error. That is why it is higher than the figures of the study; it serves to compare the rows of this table with each other |
| WER, mixed recording | The same on the ten-minute recording, where the engine also has to find where each language starts and ends |
| Speed, whole process | Length of the six recordings, 36.0 minutes in total, divided by the clock time of preparing and transcribing them. `20×` means twenty minutes of audio in one minute |
| Speed, transcription only | The same without the preparation: only the calls that transcribe the regions |
| Memory in use | Memory of the container after the six recordings, with every model it loaded: the main model and, when it is another one, Whisper tiny. It is a reading at the end, not the peak |
| Load time | From the start of the container until the engine answered that it was ready, with the weights already on the local volume |

## Results

| `ENGINE_MODEL` | Tells languages with | WER, mean of five languages | WER, mixed recording | Speed, whole process | Speed, transcription only | Memory in use | Load time |
|---|---|---|---|---|---|---|---|
| `cohere-transcribe-2.0-nano` | itself | 5.8 % | 4.1 % | 23.2× | 39.3× | 2.48 GiB | 4.1 s |
| `rumble-2-flash` | `whisper-tiny` | 6.2 % | 3.7 % | 16.1× | 18.6× | 2.88 GiB | 6.3 s |
| `canary-1b-v2-int8` | `whisper-tiny` | 6.3 % | 4.9 % | 10.8× | 11.8× | 2.48 GiB | 6.4 s |
| `parakeet-tdt-0.6b-v3` | `whisper-tiny` | 6.8 % | 5.0 % | 17.5× | 20.8× | 3.17 GiB | 14.5 s |
| `whisper-large-v3-turbo` | `whisper-tiny` | 7.4 % | 5.5 % | 12.4× | 13.8× | 2.52 GiB | 4.2 s |
| `whisper-large-v3` | `whisper-tiny` | 8.0 % | 5.2 % | 7.4× | 7.9× | 5.48 GiB | 6.2 s |
| `parakeet-tdt-0.6b-v3-int8` | `whisper-tiny` | 8.1 % | 7.2 % | 22.0× | 27.3× | 2.09 GiB | 6.3 s |
| `whisper-medium` | `whisper-tiny` | 9.5 % | 5.8 % | 11.6× | 12.9× | 2.76 GiB | 4.2 s |
| `whisper-small` | `whisper-tiny` | 13.5 % | 9.0 % | 26.8× | 34.3× | 1.68 GiB | 2.1 s |
| `whisper-base` | `whisper-tiny` | 23.2 % | 17.4 % | 50.9× | 86.6× | 0.89 GiB | 2.1 s |
| `whisper-tiny` | itself | 33.8 % | 32.6 % | 67.8× | 145.7× | 0.54 GiB | 2.1 s |

Word error rate per language, on the five-minute recordings:

| `ENGINE_MODEL` | Spanish | English | French | Italian | Portuguese |
|---|---|---|---|---|---|
| `cohere-transcribe-2.0-nano` | 3.7 % | 7.4 % | 9.1 % | 3.6 % | 5.0 % |
| `rumble-2-flash` | 3.7 % | 7.5 % | 11.8 % | 3.8 % | 4.0 % |
| `canary-1b-v2-int8` | 5.0 % | 7.8 % | 9.7 % | 2.7 % | 6.5 % |
| `parakeet-tdt-0.6b-v3` | 4.1 % | 9.3 % | 10.0 % | 4.1 % | 6.7 % |
| `whisper-large-v3-turbo` | 3.9 % | 7.1 % | 14.3 % | 7.9 % | 4.0 % |
| `whisper-large-v3` | 2.9 % | 9.7 % | 13.6 % | 10.9 % | 2.7 % |
| `parakeet-tdt-0.6b-v3-int8` | 6.2 % | 10.5 % | 13.9 % | 3.6 % | 6.3 % |
| `whisper-medium` | 4.9 % | 10.8 % | 17.3 % | 9.5 % | 4.8 % |
| `whisper-small` | 8.4 % | 13.3 % | 21.6 % | 13.1 % | 11.3 % |
| `whisper-base` | 14.4 % | 18.7 % | 35.0 % | 23.5 % | 24.6 % |
| `whisper-tiny` | 23.7 % | 18.7 % | 55.8 % | 34.8 % | 36.1 % |

## What the results show

- Every model of the catalogue transcribed the six recordings to the end. In all of them the words came in order, every time fell inside the recording, and the engine found a language for every region.
- In the recording that changes language, the engine found the same languages with every model: 54 % of the speech in Spanish, 13 % in English, 9 % in German, 9 % in Portuguese, 8 % in French and 7 % in Italian. With Cohere Transcribe as identifier the shares were 54 %, 12 %, 9 %, 10 %, 8 % and 7 %.
- The order of quality is the order of the study. Cohere Transcribe 2.0 nano writes the fewest wrong words, then Rumble 2 Flash, Canary and Parakeet; Whisper large-v3 turbo is the best of the Whisper models. Whisper large-v3 is better than turbo in Spanish and Portuguese and worse in English and Italian.
- Cohere Transcribe is also among the fastest: 23.2× for the whole process and 39.3× for the transcription alone, with 2.48 GiB. Only Whisper small, base and tiny are faster, with two to six times its errors.
- Preparing a recording (reading its audio, finding the speech and telling its languages) took about 2.5 seconds per five minutes of audio with Whisper tiny as identifier, and about 5.3 seconds with Cohere Transcribe, which tells languages with its own, larger model.
- The memory of the table is that of one slot. Each slot more adds the *memory per transcription* of the model in the [Models reference](page:reference/models), and the engine plans its slots with those figures.

## Changes to the engine that came from this check

The first run of the check found three things to correct before version 1.0.0. The figures of the table above are those of the corrected engine.

| What was found | Change | Effect |
|---|---|---|
| The configuration of Cohere Transcribe asks for weights in a 16-bit format that this processor does not compute natively | The engine loads the weights as 32-bit numbers | From about 2× to 39.3× for the transcription alone |
| Telling the language of a region cost almost as much as transcribing it: Whisper tiny heard every region whole and filled each one with silence up to 30 seconds | The identifier hears the first 10 seconds of each region (`LANGUAGE_SAMPLE_SECONDS`) and all the regions of a call together, without the filling | Preparation from about 8 seconds to about 2.5 seconds per five minutes; the same language for every test piece of 10 seconds and for 148 of 152 test pieces of varied length |
| Whisper hears clips of 30 seconds and fills a shorter one with silence; the engine gave it one region, of about 10 seconds, per clip | The engine gives Whisper all the regions of a language in the order of the recording; Whisper joins neighbours into clips of up to 30 seconds, decodes several clips together and writes its time marks while it decodes | Whisper large-v3 turbo from 3.5× to 12.4×, medium from 4.7× to 11.6×, large-v3 from 2.9× to 7.4× for the whole process |

Two notes on the last change:

- Without its time marks, Whisper medium and the smaller models stopped before the end of a long clip and left sentences out: Whisper medium wrote 13.6 % of the words wrong in Spanish instead of 4.4 %. With the marks it writes the whole clip again.
- Joining regions costs some accuracy in the smallest models. Against one clip per region, the mean error rose from 11.8 % to 13.5 % with Whisper small, from 21.6 % to 23.2 % with base, from 30.4 % to 33.8 % with tiny and from 7.4 % to 8.0 % with large-v3, while it fell from 8.0 % to 7.4 % with large-v3 turbo and went from 9.6 % to 9.5 % with medium.

## Limits of this check

- The error rate is rough, as explained above, and comes from read speech, cleaner than a recorded lesson. It ranks the models; it does not predict the error on real lessons. The study gives the exact figures in [Speech models](page:studies/speech-models).
- One transcription at a time on 8 cores. With more slots each one goes slower and the engine takes more audio at once; [Batching and parallelism](page:studies/batching-and-parallelism) measures that.
- The memory is a reading at the end of the run, not a sample of the peak, and it includes the Python runtime of the engine.
