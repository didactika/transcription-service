---
title: Language identification
summary: The language detectors the study compared, how often each is right with clips of 3, 10 and 30 seconds, what each costs, which languages are confused, and how the service tells languages as a result.
order: 40
---

A recording may arrive without its language, and the model has to be told which language to write. The study compared several ways of telling the language from the sound, including one that adds no second model. This page holds those results.

The conditions are those of the [Overview of the study](page:studies/overview): a workstation with an Intel Core i9-14900KF processor, no graphics card, and 8 threads for each detector.

## What was compared

A *language detector* is a model that listens to a piece of audio and names its language.

| Detector | What it is |
|---|---|
| Whisper tiny, base, small and medium | The language detection of the Whisper speech models, run with the `faster-whisper` library. Each one gets the same audio and names a language |
| ECAPA VoxLingua107 | A model made only to tell languages, published by SpeechBrain, that knows 107 of them |
| The language marks of Cohere Transcribe 2.0 nano | The transcription model itself, which has a mark for each language it knows. The study scored those marks on 3 windows of 20 seconds with speech |
| The text of Parakeet-TDT 0.6B v3 | Parakeet writes whatever language it hears without being told. The language is then read from the first words of its text by a text detector limited to the five languages |

Whisper large-v3 turbo was not measured as a detector: the small Whisper models already tell the five languages with 10 seconds of audio, and the large model costs many times more per clip.

## How it was measured

- **Clips.** 20 clips per language and per length, of 3, 10 and 30 seconds, in Spanish, Portuguese, French, Italian and English. Clips in Catalan, German and Galician, three languages outside the five, were used in the same number: 480 clips in all.
- **Open or limited.** Each detector was measured twice. *Open*, it chooses among every language it knows. *Limited*, it may only choose among the five languages of the study.
- **Figure.** The share of the clips in the five languages whose language the detector named correctly.

## Accuracy by length of the clip

The first three columns are the open detector, the next three the detector limited to the five languages. *Time per 30 s clip* is what the detector takes to answer for one clip of 30 seconds, with 8 threads. *Memory* is its peak memory and *Load* the time to load it.

| Detector | 3 s | 10 s | 30 s | 3 s, five languages only | 10 s, five languages only | 30 s, five languages only | Time per 30 s clip | Memory | Load |
|---|---|---|---|---|---|---|---|---|---|
| ECAPA VoxLingua107 | 97.0 % | 100.0 % | 100.0 % | 98.0 % | 100.0 % | 100.0 % | 569 ms | 1.2 GB | 3.7 s |
| Whisper base | 98.0 % | 100.0 % | 100.0 % | 98.0 % | 100.0 % | 100.0 % | 308 ms | 0.8 GB | 6.0 s |
| Whisper medium | 99.0 % | 100.0 % | 100.0 % | 99.0 % | 100.0 % | 100.0 % | 1507 ms | 1.8 GB | 2.8 s |
| Whisper small | 99.0 % | 100.0 % | 100.0 % | 100.0 % | 100.0 % | 100.0 % | 593 ms | 1.0 GB | 1.5 s |
| Whisper tiny | 98.0 % | 100.0 % | 100.0 % | 99.0 % | 100.0 % | 100.0 % | 202 ms | 0.8 GB | 6.9 s |

- With 10 seconds every detector is right on every clip, open or limited. Listening to 30 seconds adds nothing.
- With 3 seconds they are right on 97 % to 99 % of the clips, and up to 100 % when limited.
- The detectors do not differ in accuracy. They differ in cost: Whisper tiny answers in 202 ms, Whisper medium in 1507 ms.

## Which languages are confused

The table counts, for Whisper tiny limited to the five languages and clips of 10 seconds, what the detector answered for each real language. Each row holds 20 clips.

| Real language \ detected | es | pt | fr | it | en | ca | de | gl |
|---|---|---|---|---|---|---|---|---|
| es | 20 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| pt | 0 | 20 | 0 | 0 | 0 | 0 | 0 | 0 |
| fr | 0 | 0 | 20 | 0 | 0 | 0 | 0 | 0 |
| it | 0 | 0 | 0 | 20 | 0 | 0 | 0 | 0 |
| en | 0 | 0 | 0 | 0 | 20 | 0 | 0 | 0 |
| ca | 19 | 0 | 0 | 0 | 1 | 0 | 0 | 0 |
| de | 0 | 0 | 0 | 0 | 20 | 0 | 0 | 0 |
| gl | 20 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |

The five languages are never confused with each other. A language outside the five is given to its nearest relative among them: Catalan and Galician are named Spanish, German is named English. A detector limited to a list cannot say that a language is not in it.

## Whole recordings

A recording is longer than a clip, and its first seconds may be music or silence. The study tried five ways of choosing what to listen to in the ten real recordings: the first 30 seconds, 3 windows, 6 windows, 6 windows limited to the five languages, and 6 windows followed by a scan. The table gives the seconds each detector spends per recording with each one.

| Detector | First 30 s | 3 windows | 6 windows | 6 windows, five languages only | 6 windows plus scan |
|---|---|---|---|---|---|
| ECAPA VoxLingua107 | 0.6 s | 1.6 s | 3.3 s | 3.3 s | 3.2 s |
| Whisper base | 0.3 s | 0.8 s | 1.7 s | 1.7 s | 1.7 s |
| Whisper medium | 1.5 s | 4.6 s | 9.2 s | 9.2 s | 9.2 s |
| Whisper small | 0.6 s | 1.9 s | 3.9 s | 3.8 s | 3.7 s |
| Whisper tiny | 0.2 s | 0.6 s | 1.1 s | 1.1 s | 1.1 s |

Whisper medium costs about eight times what Whisper tiny costs, in every strategy. The share of recordings each strategy names correctly is not published as figures in the study, so it is not given here.

## Whole lessons

The clips above hold clean speech. A real lesson also holds noise, mumbled phrases, accents and stretches of one or two seconds, and the service names a language for each of them. The engine was therefore measured again with 27 recorded lessons, 7.8 hours and 4223 regions, 17 of them chosen because their transcripts held stretches in a language nobody spoke. Each region was named four times: by Whisper tiny and by Cohere Transcribe, each with an open choice and limited to Spanish, English, French, Portuguese and Italian.

In 150 regions, 8 minutes of speech, the four did not agree or named a language outside the five. Whisper large-v3 turbo, limited to the five languages, heard those regions whole and acted as the judge.

| Who names the language | Regions in a language nobody spoke | Regions that differ from the judge | Speech in them | Repetition loops they caused |
|---|---|---|---|---|
| Whisper tiny, open choice | 31 | 113 | 385 s | 2 |
| Whisper tiny, five languages | 0 | 102 | 324 s | 1 |
| Cohere Transcribe, open choice | 5 | 55 | 108 s | 0 |
| Cohere Transcribe, five languages | 0 | 50 | 99 s | 0 |

- **Limiting the choice removes the languages nobody spoke.** With an open choice, a mumbled phrase in Spanish was named Arabic and written in the Arabic alphabet.
- **Cohere Transcribe differs from the judge half as often as Whisper tiny.** Whisper tiny named a stretch in Portuguese as Spanish with a confidence of 0.96; transcribed as Spanish, it fell into a repetition loop.
- **The judge is a model, not a person,** of the same family as Whisper tiny. The regions on which the four agreed were not judged.

Cohere Transcribe takes longer. See [Media without a language](page:studies/engine-efficiency#media-without-a-language).

## Language from the text

Parakeet needs no language to transcribe. The study checked whether the language can be read afterwards from its text, by a text detector limited to the five languages, and how many words that takes.

| Words read | Recordings identified | Recordings |
|---|---|---|
| 5 | 9 | 10 |
| 10 | 10 | 10 |
| 25 | 10 | 10 |
| 50 | 10 | 10 |
| 100 | 10 | 10 |

Five words are enough for nine of the ten real recordings, and ten words for all of them. Reading the text takes 2.2 ms per recording and no core of the transcription.

## What the figures support

The figures support the language marks of the transcription model itself:

- They agreed with Whisper tiny on the 22 test clips on which they were checked.
- They are scored while the model is already loaded, so no second model has to be held in memory and no core is taken from the transcription.

Where another detector is needed, the figures point to Whisper tiny: as accurate as the larger ones from 10 seconds on, and the cheapest. On the short stretches of whole lessons the marks of Cohere Transcribe are right more often than Whisper tiny, so the second is a choice of speed.

## What the service does

| In the study | In the service |
|---|---|
| The marks of Cohere Transcribe tell the language | With the default model, the model itself tells the language and nothing else is loaded |
| Whisper tiny is as accurate as the larger detectors and the cheapest | Next to any main model other than Cohere Transcribe, the engine loads `whisper-tiny` for this. `ENGINE_LANGUAGE_MODEL` names another |
| 10 seconds are enough; 30 add nothing | The engine listens to the first 10 seconds of each region. `LANGUAGE_SAMPLE_SECONDS` changes it |
| A limited detector is right as often or more often on short clips | The engine lets the model choose only among the languages it can transcribe, or among those the request states |
| With an open choice, some stretches of a lesson are named in languages nobody speaks | `LANGUAGE_CANDIDATES` gives the engine the languages to choose among when a request states none |
| One language per recording, from 3 windows of 20 seconds | The service tells the language of each region, so that a recording in several languages is written in each of them |

The last row is a difference, not a finding. The study named one language per recording. The service names one per region, and checks a region shorter than 4 seconds against its neighbours. The clips of the study did not measure that behaviour; [Whole lessons](#whole-lessons) does. See [Languages and regions](page:concepts/languages-and-regions).

> [!NOTE]
> A detector limited to a list names the nearest language of the list for speech in any other language. Speech in a language the request does not state is transcribed as one of the stated languages; it is not an error.
