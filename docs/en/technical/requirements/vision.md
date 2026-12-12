---
title: Vision
summary: The problem the service solves, the product in one sentence, who needs it and what for, the qualities it aims at and what it leaves out.
order: 10
---

# Vision

This document states what the service is for. Everything in the other technical documents follows from it.

## The problem

Turning hours of recorded speech into text is slow and fragile when it is done as one long job per medium:

- a crash loses the whole medium;
- the machine is either idle or out of memory;
- a medium with two languages comes out wrong in one of them;
- whoever needs the text ends up asking again and again whether it is ready, or downloading whole videos.

## The product

**Speech to text for any audio or video at an address, as fast as the machine allows, in every language its models cover, and without falling over.**

## Who needs it

| Stakeholder | Needs | How the service answers |
|---|---|---|
| Applications | To ask for text and get it back without caring how | One request by API or by order; the result in the event or by API, in JSON, WebVTT, SubRip or text |
| Operators | To use the machine fully and never run out of memory | Windows in parallel; an engine that admits work by memory and slots, and says when it is full |
| Multilingual content | Each part in its language | Languages found region by region; segments never mix two |
| Integrators | To react to what happens | Orders and events on a message bus, with a contract |
| Security | No open door to the network or the data | Allow list of media hosts, private networks refused, engine without public port, scopes, short retention |

Some terms of the table, used in all these documents:

| Term | Meaning |
|---|---|
| Medium | The audio or video file to transcribe, at an HTTPS address |
| Region | A stretch of continuous speech inside a medium |
| Window | A stretch of about ten minutes of a medium, cut between regions, that is transcribed on its own |
| Segment | One line of the result: a start, an end, a text and a language |
| Slot | The capacity of the engine to transcribe one window |
| Order | A message another service sends on the message bus to ask for something |
| Event | A message the service publishes on the message bus when something happens |
| Scope | A permission carried by a credential |

## Qualities

| Quality | Target | How it is met or measured |
|---|---|---|
| Speed | The model is the only bottleneck | Without the model, the control plane alone handles about 650 hours of audio per hour of clock. Measured with 40 transcriptions of a medium of 192 seconds asked for at once, one API, one worker with `WORKER_CONCURRENCY=4` and one engine running the model without weights (`ENGINE_MODEL=fake`), on a workstation with 32 cores and 24 GiB of memory for Docker |
| Not falling over | No death by memory; a crash repeats at most the windows that were running | The engine admits work by a memory budget. Recovery was tested by killing the worker and the engine in the middle of 12 transcriptions: the 12 completed, with exactly one result and one `transcription_completed` each, and no work done twice |
| Any language | Those of the catalogue of models; a missing one is refused with its code | `language_unsupported` for the medium, or `transcribed: false` for a secondary language |
| Several languages | Each region in its language | Tested with generated bilingual media, end to end with the real engine |
| Same text | The windows joined give the text of the whole | Windows are cut between regions of speech, so no word is split |

## Out of scope

- **Knowing where a medium comes from or what its text is for.** The service reads an address and gives back a `reference` it does not interpret.
- **Translating, captioning or storing media.** Other services do that, from its events.
- **Keeping results.** They are deleted `RESULT_RETENTION_HOURS` after completion.

## Related documents

- [Use cases](./use-cases.md) turn these needs into cases and rules.
- [Architecture](../design/architecture.md) shows how the service is built to meet the qualities.
