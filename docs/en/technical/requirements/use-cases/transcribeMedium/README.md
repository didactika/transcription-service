---
id: UC-003
name: transcribeMedium
title: Transcribe a medium
actor: Requester, OrderingService
package: Transcription
status: draft
origin: code
sourceOfTruth: code
entryPoints: TRANSCRIPTION_PLAN, TRANSCRIPTION_WINDOW, TRANSCRIPTION_ASSEMBLY, MEDIA_RELEASE, main.worker
requirement: RF-002, RF-003, RF-013, RF-014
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
| Secondary actors | Media host, which serves the audio to the engine; Operator, who receives `notification_generated` when the engine needs a hand or a job fails for good. |
| Package | Transcription |
| Goal | Turn the speech of a stored request into segments, each in its language, leaving out what the speech model could only write as a loop. |
| Type | Secondary, essential |
| Level | Subfunction |
| Trigger | The `worker` claims the `TRANSCRIPTION_PLAN` job of a request in `queued` when its turn comes. |
| Requirement | RF-002, RF-003, RF-013, RF-014 |
| Domain entities | Request, Medium, Region, Window, Segment, Review stretch, Transcript, Model, Job |

## Context

Once a request is stored, the work runs by itself in the `worker` and the speech engine. It is split into jobs so that a crash repeats one window, not the whole medium, and so that the windows of one medium run in parallel on every free slot of the engine. A greedy speech model sometimes falls into a loop and writes the same word hundreds of times over a stretch; the engine finds those loops, decodes the stretch again, and leaves out what still loops, saying where, so that no noise reaches the result.

## Stakeholders and interests

| Stakeholder | Interest |
| --- | --- |
| Requester, Ordering service | A result whose segments never mix two languages, with no repeated noise, and a list of the stretches left out to check; an outcome, good or bad, with its reason and side. |
| Person reading the subtitles | Text that follows the speech, never a word repeated hundreds of times. |
| Operator | The engine never runs out of memory; outages and a refused token make the work wait, not fail, and raise one alert; failures of the service are told apart from those of the requester. |
| Media host | Its medium is read once, only its audio, and only at an address the service may read. |

## Preconditions

- A request in `queued` with its `TRANSCRIPTION_PLAN` job, let into the pipeline when its turn comes (`WORKER_PIPELINE_REQUESTS`, `WORKER_PREPARED_RESERVE`).
- The engine is ready, with its main model and its language model in memory.

## Postconditions

- Success: The request is `completed`; its result is stored with its fingerprint and its `review`, the stretches left out, empty when none was; `transcription_completed` is published in one or more parts; the engine releases its copy of the audio.
- Failure: The request is `rejected` (its address, medium or languages) or `failed` (the engine, attempts or waits run out, a result too large for the events) with a `reason_code` and `failure.side`; `transcription_failed` is published, its windows and queued jobs are dropped and its medium released.
- Minimal guarantee: a stretch left out never fails a request, and a job that arrives after its request ended changes nothing and is skipped with its reason.

## Main flow

| Step | Actor | System |
| --- | --- | --- |
| 1 |  | The `worker` claims the plan of a queued request with an address while the prepared reserve and the pipeline have room, one per claim, the first in the order of the queue. |
| 2 |  | Moves the request to `preparing`, waiting for a lane of the engine (`waiting_lane`); when the call has its lane, writes the call `started` and the stage `reading`, and asks the engine to prepare the medium with the options of the request (`transcript_mode`, `region_max_seconds`). |
| 3 | The media host serves the medium. | The engine first checks that the models of the expected languages can do the options; it checks the address again, has ffmpeg read only its audio into its cache as one channel at 16 kHz, and finds the regions of speech, none longer than `region_max_seconds` or, without it, `REGION_MAX_SECONDS`. |
| 4 |  | The engine tells the language of each region from its first `LANGUAGE_SAMPLE_SECONDS` with the model that identifies languages, and answers the medium, its regions and its languages with their shares. |
| 5 |  | Keeps the languages that have a model and cuts their regions into windows of about `WINDOW_SECONDS`, always between regions. |
| 6 |  | In one transaction moves the request to `prepared`, stores the windows, queues one `TRANSCRIPTION_WINDOW` job per window and publishes `language_detected`. |
| 7 |  | Claims windows on any worker, as many at once as the engine has slots, shared between the requests that have windows. |
| 8 |  | When the call of a window has its slot, marks the window `RUNNING`; the first one moves the request to `transcribing` and publishes `transcription_started`. |
| 9 |  | The engine groups the regions of the window by language and sends each group to the model of its language, in batches, in the `transcript_mode` of the request. |
| 10 |  | The engine looks for repetition loops in the words of each piece, finds none, and answers the words with their times, the model of each language and an empty `review`. |
| 11 |  | Stores the words, the models and the `review` of the window; the last window to finish moves the request to `assembling` and queues `TRANSCRIPTION_ASSEMBLY` in the same transaction. |
| 12 |  | Joins the words in time order into segments of at most `SEGMENT_MAX_CHARS` and `SEGMENT_MAX_SECONDS` that never mix two languages, gathers the `review` of every window in time order, computes the fingerprint and cuts the result into events of `EVENT_MAX_BYTES`. |
| 13 |  | In one transaction marks the request `completed`, forgets its address, stores the transcript, deletes the windows, queues `MEDIA_RELEASE` and publishes `transcription_completed`; the release has the engine delete the audio. |

## Alternative flows

| ID | Starts at step | Condition | Behaviour | Ends |
| --- | --- | --- | --- | --- |
| A1 | 1 | The request is an order without `media.url`. | Moves it to `awaiting_media` and publishes `media_requested`; the plan waits until `provide_media` moves it to `preparing` ([Order a transcription](../orderTranscription/README.md), A3 to A5). | Step 2 |
| A2 | 4 | The request expects one language. | Takes it without identifying; several expected languages narrow the choice. A request that expects none leaves it to `LANGUAGE_CANDIDATES`. | Step 5 |
| A3 | 5 | The medium has no speech. | Plans no windows; moves the request straight to `assembling` and queues the assembly, which completes it with no segments and an empty `review`. | Step 12 |
| A4 | 5 | A secondary language has no model. | Leaves its regions out of the windows and lists the language with `transcribed: false`. | Step 6 |
| A5 | 2, 8 | The engine is full (`429`). | Puts the call back, waits without spending an attempt; the request waits for `engine_busy`. | Same step |
| A6 | 2, 8 | The engine does not answer (no answer, `502`, `503`, `504`). | Waits without spending an attempt as long as it lasts (`engine_outage`); past `ENGINE_UNAVAILABLE_GRACE_MS` raises `notification_generated` (`engine_unavailable`), at most once every ten minutes per process. | Same step |
| A7 | 2, 8 | The engine refuses the token of the service (`401`, `403`). | Waits for an operator (`operator`) without spending an attempt and raises `notification_generated` (`engine_unauthorized`). | Same step |
| A8 | 9 | The engine lost the medium (`404 media_not_found`), after a restart. | Reads the medium again once for all the windows of the request (`reading_again`), keeps the new medium and transcribes. | Step 9 |
| A9 | 3, 9 | The address of an order stopped opening the medium (`media_access_denied`) and questions are left. | Drops the address and publishes `media_requested`: a request being prepared goes back to `awaiting_media`; one with windows keeps them and they wait for the requester. | A1 |
| A10 | 10 | A piece has a repetition loop: the same word, or group of up to four words, at least `ENGINE_LOOP_REPEATS` times in a row. | Decodes the piece again in two parts, split where the loop starts (in the middle when that is less than a second from an end); neither part loops, so their words replace those of the piece. Counts the loop found and recovered. | Step 10 |
| A11 | A10 | The loop comes back in the parts. | Leaves the words of the loop out, keeps the words before and after it, and reports its stretch in `review` with `reason: repetition`. Counts the loop found and cut. The request still completes. | Step 11 |
| A12 | 10 | `ENGINE_LOOP_REPEATS` is `0`. | Does not look for loops. | Step 11 |
| A13 | 11 | The engine does not report `review`. | Stores an empty `review` for the window. | Step 11 |
| A14 | 2, 8 | A call fails for a reason that may pass: the engine failed, did not answer within `ENGINE_CALL_DEADLINE_MS`, or the medium cannot be reached for now. | Tries again with a random wait that doubles (`retrying`), spending an attempt. | Same step or E4 |
| A15 | Any | The request ended meanwhile (canceled, rejected, failed). | The job changes nothing and is skipped with its reason; a medium prepared for it is released. | End |

## Exception flows

| ID | Starts at step | Condition | Behaviour | Ends |
| --- | --- | --- | --- | --- |
| E1 | 3 | The medium cannot be read: an address the engine may not read (`media_host_not_allowed`), no access for a request of the API or with no questions left (`media_access_denied`), not media or no audio (`media_unsupported`), longer than `MAX_MEDIA_SECONDS` (`media_too_long`). | Rejects the request with the code of the engine (`side: requester`) and publishes `transcription_failed`. | End |
| E2 | 5 | None of the languages of the speech has a model. | Rejects the request with `language_unsupported` and releases the medium. | End |
| E3 | 2, 8 | The engine refuses the call as not valid (`400`, or `422` that may not be retried). | Ends the request at once: `rejected` with the code of the engine when it is a failure code, otherwise `failed` with `engine_rejected`. | End |
| E4 | A14 | The job runs out of `WORKER_MAX_ATTEMPTS`. | Fails the job and ends the request with the code the job kept (`engine_unavailable`, `media_unreachable`), otherwise `retries_exhausted`, and raises `notification_generated` (`transcription_job_failed`). | End |
| E5 | A5, A6, A7 | A job keeps waiting for more than six hours. | Fails the job and the request with `engine_unavailable` and raises `notification_generated`. | End |
| E6 | 12 | The result cannot be cut into events of `EVENT_MAX_BYTES`. | Fails the request once with `event_too_large` (`side: service`). | End |
| E7 | 3, 9 | A model of the request cannot do its options (`422 option_unsupported`): an order with `clean` for a model that writes `verbatim` only, or a request of the API the engine could not check first. | Rejects the request with `option_unsupported` (`side: requester`) before the medium is read and publishes `transcription_failed`, without `allowed`. Never transcribes it with other options. | End |

## Business rules

| ID | Rule |
| --- | --- |
| RN-003 | Languages are found region by region. One expected language fixes it; several narrow the choice. |
| RN-004 | No segment mixes two languages. A secondary language without a model is left out and listed with `transcribed: false`; only a medium none of whose languages has a model is rejected, with `language_unsupported`. |
| RN-005 | A medium without speech completes with no segments. |
| RN-006 | An engine that is full, does not answer or refuses the token makes a job wait without spending an attempt. An engine that lost the medium reads it again. |
| RN-012 | A job that runs out of attempts fails its request and raises `notification_generated`. |
| RN-016 | The models come from configuration; Cohere Transcribe identifies languages itself, any other main model gets `whisper-tiny` unless `ENGINE_LANGUAGE_MODEL` names one. |
| RN-018 | `rejected` when only the requester can act, `failed` when the service could not finish; `failure.side` says which. |
| RN-019 | At most `WORKER_PIPELINE_REQUESTS` requests are worked on at once; one queued request is let in per claimed plan. |
| RN-020 | A repetition loop is a run of the same word, or group of up to four words, at least `ENGINE_LOOP_REPEATS` times; `0` turns the search off. |
| RN-023 | An option is never ignored: what a model of the request cannot do is refused with `option_unsupported`, and a piece with a loop is decoded again in the same `transcript_mode`. |
| RN-021 | A piece with a loop is decoded again in two parts; what loops again is left out and reported with `reason: repetition`. |
| RN-022 | A stretch left out never fails the request; the transcript and `transcription_completed` list it in `review`. |
| RN-023 | The medium of an order is asked for only when its turn comes; an address that stops opening the medium asks for a new one. |

## Special requirements

| ID | How it constrains this use case |
| --- | --- |
| RNF-001 | Windows of one medium run in parallel on every free slot; the control plane is never the bottleneck. |
| RNF-002 | A crash repeats at most the windows that were running; every status change is conditional, so no work is done twice. |
| RNF-003 | The engine admits work by slots within `ENGINE_MEMORY_SHARE` and answers `429` when full. |
| RNF-004 | The engine checks the address again, every address the name resolves to and every redirection. |
| RNF-007 | The address is forgotten when the request completes, fails or is canceled. |
| RNF-010 | A loop of the model never reaches the result as text; real repetitions below `ENGINE_LOOP_REPEATS` are kept. |

## Extension points

| Point | Use case |
| --- | --- |
| Step 1, A1 and A9 | The medium is given by the ordering service in [Order a transcription on the bus](../orderTranscription/README.md) (UC-002, A4). |
| Any step while the request is worked on | [Cancel a transcription](../cancelTranscription/README.md) (UC-006). |

## Scenarios

| ID | Path | Expected outcome | Covered by |
| --- | --- | --- | --- |
| S1 | Main flow | Transcribed window by window; result and `transcription_completed` with its fingerprint | `tests/integration/transcriptions.spec.ts:62` |
| S2 | Main flow, statuses | `stage` and `waiting_for` at every step | `tests/integration/request-lifecycle.spec.ts:59` |
| S3 | Steps 4, 5 and 12 | Each region in its language; segments in one language each | `engine/tests/test_server.py:65`, `tests/integration/transcriptions.spec.ts:119`, `tests/unit/domain.spec.ts:45` |
| S4 | Step 5 | Windows cut between regions, of about the target length | `tests/unit/domain.spec.ts:12` |
| S5 | Step 10 | A piece without loops is decoded once | `engine/tests/test_loops.py:122` |
| S6 | A1 | The medium asked for only when the turn comes, transcribed once given | `tests/integration/transcriptions.spec.ts:271` |
| S7 | A2 | One expected language taken without identifying | `engine/tests/test_server.py:76` |
| S8 | A3 | No speech: completed with no segments | `tests/integration/transcriptions.spec.ts:200`, `tests/unit/domain.spec.ts:28` |
| S9 | A4 and E2 | A secondary language left out; a medium with no supported language rejected | `tests/integration/transcriptions.spec.ts:140`, `tests/unit/domain.spec.ts:21` |
| S10 | A5 and A8 | Waits while the engine is full; prepares the medium again when the engine lost it | `tests/integration/transcriptions.spec.ts:228`, `engine/tests/test_server.py:135` |
| S11 | A8 | A lost medium read again once for all the windows | `tests/integration/transcriptions.spec.ts:458` |
| S12 | A6 | Waits for an engine that is not there, without attempts or failed calls; alert past the grace | `tests/unit/engine-outage.spec.ts:75`, `tests/integration/transcriptions.spec.ts:504`, `tests/unit/requests.spec.ts:136` |
| S13 | A7 | Waits for an operator while the token is refused | `tests/integration/request-lifecycle.spec.ts:124` |
| S14 | A9 | A new address asked for when the engine lost the medium of a window and the address expired | `tests/integration/transcriptions.spec.ts:480` |
| S15 | A10 | A loop that does not come back once the piece is split is recovered | `engine/tests/test_loops.py:103` |
| S16 | A11 | A loop that comes back is left out and its stretch given for review; stored, in the result and in the event | `engine/tests/test_loops.py:113`, `tests/integration/transcriptions.spec.ts:159` |
| S17 | A10, A12 and RN-020 | What makes a loop: twenty repetitions do, eight do not; groups, case, accents; `0` finds none; the threshold read from the environment | `engine/tests/test_loops.py:24`, `engine/tests/test_loops.py:30`, `engine/tests/test_loops.py:35`, `engine/tests/test_loops.py:42`, `engine/tests/test_loops.py:49`, `engine/tests/test_loops.py:134` |
| S18 | A13 | Empty `review` from an engine that does not report it | `tests/integration/transcriptions.spec.ts:185` |
| S19 | A10 and A11, counters | Loops found, recovered and cut at `/metrics` | `engine/tests/test_server.py:266` |
| S20 | A14 and E1 | Fails at once when the address no longer gives access; retries when the medium cannot be reached for now | `tests/integration/transcriptions.spec.ts:215` |
| S21 | A14 | Gives up on a call past its deadline and keeps its row retrying | `tests/unit/engine-outage.spec.ts:101` |
| S22 | E3 | `engine_rejected` for a call the engine refuses as not valid | `tests/unit/requests.spec.ts:125` |
| S23 | E4 | Request failed and `notification_generated` when a job ends in `FAILED` | `tests/integration/worker.spec.ts:61` |
| S24 | E5 | A process waiting past the ceiling fails | `tests/unit/worker-limits.spec.ts:74` |
| S25 | E6 | `event_too_large` once, as a fault of the service | `tests/integration/request-lifecycle.spec.ts:137` |
| S26 | Step 1 and RN-019 | Queued requests let in one per claim while the reserve and the pipeline have room | `tests/integration/transcriptions.spec.ts:297` |
| S27 | Steps 2, 3 and 9 | The options reach the preparation, every window and the reading again of a lost medium; without them the calls are as before | `tests/integration/transcript-options.spec.ts:61`, `tests/integration/transcript-options.spec.ts:80`, `tests/integration/transcript-options.spec.ts:47` |
| S28 | Steps 3 and 9 in the engine | Regions no longer than asked; `clean` asked of the Cohere processor and of the model also when it decodes again | `engine/tests/test_server.py:296`, `engine/tests/test_server.py:285`, `engine/tests/test_models.py:255` |
| S29 | A10 and A11 with `clean` | A loop decoded again in the same style; one that comes back left out for review | `engine/tests/test_loops.py:145`, `engine/tests/test_loops.py:153` |
| S30 | E7 | A model without `clean` refuses it at the check, at the preparation and in a window; no other model writes `verbatim` in its place | `engine/tests/test_server.py:308`, `engine/tests/test_models.py:302`, `engine/tests/test_catalogue.py:200`, `tests/unit/requests.spec.ts:185` |
| S27 | Step 7 | Slots shared between requests | `tests/integration/window-scheduling.spec.ts:93` |
| S31 | Step 4, A2 | A request without languages chooses among `LANGUAGE_CANDIDATES`; a single one is taken without identifying; one the engine cannot tell stops it at start | `engine/tests/test_server.py:85`, `engine/tests/test_server.py:95`, `engine/tests/test_catalogue.py:55`, `engine/tests/test_catalogue.py:63` |
| S28 | A15 | A medium prepared for a request canceled meanwhile is released | `tests/integration/request-lifecycle.spec.ts:91` |

## Specification

Behaviour source of truth: [specification.puml](./specification.puml)

### The request

![The request](./specification.svg)

### The windows

![The windows](./specification-windows.svg)
