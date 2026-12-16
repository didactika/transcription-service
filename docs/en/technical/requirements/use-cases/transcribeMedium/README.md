---
id: UC-003
name: transcribeMedium
title: Transcribe a medium
actor: Requester, Ordering service
package: Transcription
status: draft
origin: code
sourceOfTruth: code
requirement: RF-002, RF-003
includes: 
extends: 
---

# UC-003 Transcribe a medium

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | **Requirements** | [Analysis](../../../analysis/use-cases/transcribeMedium/README.md) | [Design](../../../design/use-cases/transcribeMedium/README.md) | [Implementation](../../../implementation/use-cases/transcribeMedium/README.md) | [Tests](../../../implementation/use-cases/transcribeMedium/README.md#tests) |

## Use-case information

| Field | Value |
| --- | --- |
| Actor | Requester, Ordering service |
| Package | Transcription |
| Goal | Turn the speech of a stored request into segments, each in its language. |
| Type | Secondary, essential |
| Level | Subfunction |
| Requirement | RF-002, RF-003 |
| Domain entities | Request, Medium, Region, Window, Segment, Transcript, Model, Job |

## Context

Once a request is stored, the work runs by itself in the `worker` and the speech engine. It is split into jobs so that a crash repeats one window, not the whole medium, and so that the windows of one medium run in parallel on every free slot of the engine.

## Preconditions

- A request in `queued` with its `TRANSCRIPTION_PLAN` job, let into the pipeline when its turn comes (`WORKER_PIPELINE_REQUESTS`).
- The engine is ready, with its main model and its language model in memory.

## Postconditions

- Success: The request is `completed`, its result is stored with its fingerprint and `transcription_completed` is published; the engine releases its copy of the audio.
- Failure: The request is `rejected` (its address, medium or languages) or `failed` (the engine, attempts or waits run out, a result too large for the events) with a `reason_code` and `failure.side`, and `transcription_failed` is published.

## Main flow

| Step | Actor | System |
| --- | --- | --- |
| 1 |  | Takes the plan job and moves the request to `preparing`; the engine reads only the audio of the medium and finds the regions of speech and the language of each. |
| 2 |  | Cuts the speech into windows of about `WINDOW_SECONDS`, always between regions, and queues one job per window, moving the request to `prepared`; publishes `language_detected`. |
| 3 |  | Transcribes each window on any worker and any free slot, in any order; the first window to start moves the request to `transcribing` and publishes `transcription_started`; the engine groups the regions by language and sends each group to its model. |
| 4 |  | When the last window is done, the request moves to `assembling`; the assembly joins the words into segments of at most `SEGMENT_MAX_CHARS` and `SEGMENT_MAX_SECONDS`, never mixing two languages. |
| 5 |  | Stores the result, marks the request `completed`, queues the release of the audio and publishes `transcription_completed`, in one transaction. |

## Alternative flows

| ID | Starts at step | Condition | Behaviour | Ends |
| --- | --- | --- | --- | --- |
| A1 | 1 | The medium cannot be read, or none of its languages has a model. | Rejects the request with its code (`language_unsupported` and others). | End |
| A2 | 2 | The medium has no speech. | Moves it straight to `assembling` and completes it with no segments. | Step 5 |
| A3 | 3 | The engine is full, does not answer, refuses the token of the service, or lost the medium after a restart. | Waits without spending an attempt, raising `notification_generated` for an outage longer than `ENGINE_UNAVAILABLE_GRACE_MS` or a refused token; or reads the medium again. A wait longer than six hours fails the request with `engine_unavailable`. | Step 3 or End |
| A4 | 3 | A call fails for a reason that may pass. | Retries with a random wait that doubles, up to `WORKER_MAX_ATTEMPTS`; then fails the request. | Step 3 or End |
| A5 | 3 | The engine refuses the call as not valid (`400`, or `422` that may not be retried). | Ends the request at once with the code of the engine, or `failed` with `engine_rejected`. | End |
| A6 | 4 | The result cannot be cut into events of `EVENT_MAX_BYTES`. | Fails the request once with `event_too_large`. | End |

## Business rules

| ID | Rule |
| --- | --- |
| RN-003 | Languages are found region by region. One expected language fixes it; several narrow the choice. |
| RN-004 | No segment mixes two languages. A secondary language without a model is left out and listed with `transcribed: false`; only a medium none of whose languages has a model is rejected, with `language_unsupported`. |
| RN-005 | A medium without speech completes with no segments. |
| RN-006 | An engine that is full, does not answer or refuses the token makes a job wait without spending an attempt. An engine that lost the medium reads it again. |
| RN-016 | The models come from configuration: `ENGINE_MODEL` for speech, `ENGINE_LANGUAGE_MODEL` to identify languages, `ENGINE_LANGUAGE_ROUTES` to send some languages to another model. |

## Specification

Behaviour source of truth: [specification.puml](./specification.puml)

![Specification](./specification.svg)
