---
title: Languages and regions
summary: How the engine finds the speech, cuts it into regions, tells the language of each region and what it does with several, unsupported or stated languages.
order: 20
---

A recording may hold more than one language: a lesson in Spanish with quotations in English, a panel in two languages. For that reason the service never decides one language for the whole medium. It decides the language of each stretch of speech.

## Finding the speech

The engine first reads the audio as 16 kHz mono sound. A *voice activity detector*, a small model that tells speech from silence, music and noise, then marks where somebody speaks. The engine uses Silero VAD for this.

Each stretch of continuous speech is a *region*. The detector closes a region at a silence of half a second or more, keeps 0.2 seconds of margin around the speech, and never makes a region longer than `REGION_MAX_SECONDS` (28 seconds by default), because that is the longest piece a speech model takes in one go. A request through the API may set another length with `options.region_max_seconds`, within the clip of the model: 1 to 35 seconds for Cohere Transcribe 2.0, 1 to 30 for the others.

Everything outside the regions is ignored: silence, music and applause are not sent to the models. A medium with no region at all completes with an empty result; it is not a failure.

## Telling the language of each region

For every region the engine asks one model which language it hears. That model is the *language model* of the engine (see [Models](page:concepts/models#the-language-model)).

The model does not listen to the whole region. It hears only its first `LANGUAGE_SAMPLE_SECONDS` (10 seconds by default). In the [study on language identification](page:studies/language-identification), 10 seconds told the language as well as 30 seconds, at a fraction of the work.

The model answers with a language and a *confidence*, a number between 0 and 1 that says how sure it is. The engine only lets it choose among the languages the request states or, when it states none, among those of `LANGUAGE_CANDIDATES`. With that variable empty, the choice is open to every language the engine can both identify and transcribe.

## Smoothing short regions

A very short region, such as a single foreign word or a name, does not give enough sound to tell a language reliably. Left alone, it could split a sentence into three segments in two languages.

So a region shorter than `LANGUAGE_MIN_SPAN_SECONDS` (4 seconds by default) is checked against its neighbours:

| Situation of the short region | Language it gets |
|---|---|
| The region before and the region after share a language | That language |
| Its own language is the language of one of its neighbours | It keeps it: it starts or ends a run of that language |
| Its neighbours differ from it and from each other | The language of the longer neighbour |
| It has no neighbour | It keeps its own |

Set `LANGUAGE_MIN_SPAN_SECONDS` to `0` to switch smoothing off.

## Several languages in one medium

The plan adds up the seconds of speech in each language. The result of that sum is in the request and in the event `language_detected`:

```json
{
  "language": "es",
  "languages": [
    { "language": "es", "speech_seconds": 2496.3, "share": 0.8, "confidence": 0.96, "transcribed": true },
    { "language": "en", "speech_seconds": 624.1, "share": 0.2, "confidence": 0.93, "transcribed": true }
  ]
}
```

| Field | Meaning |
|---|---|
| `language` | The *main language*: the one with most seconds of speech |
| `languages` | Every language found, the main one first |
| `speech_seconds` | Seconds of speech in that language |
| `share` | Part of the speech in that language, from 0 to 1 |
| `confidence` | Average confidence of its regions, weighted by their length |
| `transcribed` | Whether a model of the engine transcribes that language |

Each region is transcribed by the model of its own language. When the result is assembled, a segment is closed whenever the language changes, so no segment mixes two languages. A segment in a language other than the main one carries its own `language` field, and in WebVTT it is wrapped in a `<lang>` mark. See [Read the result](page:guides/read-the-result).

## Languages without a model

The engine transcribes the languages of its main model plus the languages routed to other models. `GET /v1/languages` lists them.

| Case | What happens |
|---|---|
| A secondary language has no model | Its regions are left out of the windows and of the segments. The language is still listed, with `transcribed: false` |
| No language of the speech has a model | The request is rejected with `language_unsupported`, which is not worth retrying |

Note that the language model only chooses among languages the engine transcribes. Speech in a language outside that set is therefore usually given the closest language the engine knows, not reported as unsupported. `transcribed: false` appears mainly when the request states a language that the engine has no model for.

## When the request states the languages

`options.languages` lets the requester say what to expect.

| `options.languages` | What the engine does |
|---|---|
| Empty or left out | Detects among the languages of `LANGUAGE_CANDIDATES`, or among every language it can identify and transcribe when that variable is empty |
| One language | Takes it as given for every region. Nothing is detected, which is faster, and every confidence is 1 |
| Several languages | Detects, but chooses only among them |

Stating the languages is the best protection against confusions between close languages. In the study, a detector limited to Spanish, Portuguese, French, Italian and English gave Catalan and Galician speech as Spanish, and German speech as English, because those were the closest choices it was allowed.

When the requester does not know the language but the operator knows which languages the media are in, `LANGUAGE_CANDIDATES` gives the engine that list. An open choice has a cost: with noise, a mumbled phrase or an accent, the model may name a language nobody speaks in the medium, and then writes that stretch in that language and even in another alphabet. See [Whole lessons](page:studies/language-identification#whole-lessons).

## Settings

| Variable of the engine | Default | Effect |
|---|---|---|
| `REGION_MAX_SECONDS` | `28` | Longest region |
| `LANGUAGE_CANDIDATES` | empty | Languages to choose among when the request states none |
| `LANGUAGE_SAMPLE_SECONDS` | `10` | Seconds of each region heard to tell its language |
| `LANGUAGE_MIN_SPAN_SECONDS` | `4` | Regions shorter than this take the language around them |
| `ENGINE_LANGUAGE_MODEL` | depends on the main model | The model that tells the languages |
