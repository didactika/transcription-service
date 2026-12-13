---
title: Overview
summary: What the transcription service is, what it takes in and gives back, the pieces it is made of and the words this documentation uses.
order: 10
---

The transcription service turns the speech of an audio or video file into text. You give it the HTTPS address of a file, which this documentation calls a *medium*, and it gives back the text cut into timed pieces that can be shown as subtitles.

It is built to use the whole machine without running out of memory, to cope with a medium that holds several languages, and to lose as little work as possible when a process stops.

## What it takes in and what it gives back

| You give | You get |
|---|---|
| The HTTPS address of an audio or video file | A transcription with a status you can follow |
| Optionally: your own identifier, a free text of yours, a priority, the languages you expect and the shape of the subtitle pieces | The languages found in the speech, with the seconds of speech in each one |
| | The text as JSON, WebVTT, SubRip or plain text, and the time of every word if you asked for it |
| | Events on a message bus that tell each step, the last one with the whole text |

The service reads only the audio of the medium. It never downloads a whole video, never stores the medium, and deletes the result after a set time (seven days by default).

There are two ways to ask, with the same body:

- the HTTP API, `POST /v1/transcriptions`;
- an *order*, a message named `transcribe_media` published on a RabbitMQ message bus.

## What happens to a request

1. The service checks the address and stores the request.
2. The speech engine reads the audio, finds the stretches where somebody speaks and tells the language of each stretch.
3. The speech is cut into pieces of work of about ten minutes, always between two stretches of speech, so that no word is split.
4. The pieces are transcribed in parallel, each stretch with the model of its language.
5. The words are joined into subtitle pieces that never mix two languages, and the result is stored and published.

[How it works](page:concepts/how-it-works) follows a request step by step.

## The pieces

The service is a *control plane* (the part that takes requests, keeps their state and hands out work) written in TypeScript with NestJS, plus a *speech engine* (the part that touches audio and models) written in Python. The control plane is one container image that runs as four processes.

| Piece | What it does |
|---|---|
| `api` | Answers the HTTP API. It keeps no state of its own, so several copies can run side by side |
| `worker` | Takes work from the queue: planning, transcribing each piece, assembling the result, releasing the audio and deleting old data. Several can run together |
| `subscriber` | Reads the orders from the message bus. Not needed when everything is asked through the API |
| `publisher` | Sends the events to the message bus. Not needed when events are switched off |
| Speech engine | Reads the audio with ffmpeg, finds the speech, tells the languages and transcribes, within a memory budget. It has no public port |
| PostgreSQL | Holds the requests, the results, the queue of work and the messages waiting to be sent |
| RabbitMQ | The message bus for orders and events. Optional |
| Migration image | A second image of the control plane that applies the database changes before a new version starts |

## Glossary

| Term | Meaning |
|---|---|
| Medium | The audio or video file to transcribe, named by its HTTPS address |
| Request | One transcription asked for. It is identified by `request.uuid` |
| Reference | A free text of yours, up to 200 characters, that the service stores and gives back unchanged in every answer and event |
| Control plane | The four processes that take requests, keep their state and hand out work; they never touch audio |
| Speech engine, engine | The Python process that reads audio and runs the speech models |
| Speech model, model | A neural network that writes the text of a piece of audio. See [Models](page:concepts/models) |
| Weights | The files of a model, downloaded once and loaded in memory |
| Region | A stretch of continuous speech found in the audio, at most 28 seconds long by default, with one language |
| Window | A piece of work: the regions of about ten minutes of the medium, transcribed in one call to the engine |
| Segment | One piece of text of the result, timed in milliseconds, in one language; a subtitle line |
| Slot | One piece of work the engine runs at a given moment; the engine has a fixed number of slots |
| Thread | One core working for a slot; each slot has its own team of threads |
| Batch | Several regions given to a model in one go, which is faster than one by one |
| Job | One unit of work stored in the queue, such as "transcribe window 3 of this request" |
| Queue | The table of PostgreSQL where jobs wait; it survives restarts |
| Lease | The reservation a worker holds on a job while it runs it; it expires if the worker dies |
| Order | A message that asks the service to do something: `transcribe_media` or `cancel_transcription` |
| Event | A message the service publishes to tell that something happened, such as `transcription_completed` |
| Message bus | The RabbitMQ broker through which orders and events travel |
| Routing key | The label of a message on the bus, used to deliver it to the queues that asked for it |
| Outbox | A table where events are written in the same database transaction as the change they tell about, and from which the publisher sends them |
| Inbox | A table that remembers the orders already received, so that a repeated delivery does nothing twice |
| Idempotency | Asking twice gives the same result as asking once; here, a repeated `request.uuid` creates no new work |
| Service key | A random credential created by the operator and sent in the `Authorization` header |
| JWT | A signed token issued by an identity provider, accepted as a credential when an issuer is configured |
| Scope | A permission attached to a credential, such as `transcriptions:write` |
| Fingerprint | The SHA-256 hash of the segments, used to check that a result arrived complete |
| Retention | How long a kind of record is kept before the service deletes it |
| Word error rate (WER) | The share of words a model writes wrong, the main measure of quality in the [studies](page:studies/overview) |

## Where to go next

- [Installation](page:getting-started/installation) to run the service with Docker Compose or Kubernetes.
- [First request](page:getting-started/first-request) to transcribe a medium from nothing.
- [Choose a model](page:guides/choose-a-model) to decide which speech model fits your languages and your machine.
- [API reference](page:reference/api) and [events reference](page:reference/events) for every endpoint and message.
