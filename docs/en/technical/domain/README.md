---
id: DOM
status: draft
origin: code
sourceOfTruth: code
---

# Domain model

## Purpose

Turning hours of recorded speech into text is slow and fragile when it is done as one long job per medium: a crash loses the whole medium, the machine is either idle or out of memory, and a medium with two languages comes out wrong in one of them. The service reads only the audio of a medium at an address, finds the speech and the language of each part, transcribes many parts at once and gives back segments, each in its language. When the speech model gets stuck writing the same words over a stretch, the service leaves that stretch out and says where it is, instead of publishing noise. This model names the concepts behind that work.

## Hierarchy of entities

The vertical position of an entity expresses its importance to the project objective. It is not UML inheritance or composition.

| Level | Meaning | Entities | Why they are here |
| --- | --- | --- | --- |
| 1 | Core: the project cannot exist without them | Request | The service exists to take a request for the text of a medium and carry it to its end. |
| 2 | Structural: depend directly on the core | Medium, Window, Transcript | A request reads one medium, is worked window by window and ends in one transcript. |
| 3 | Detail: qualify or specialise level 2 | Region, Segment, Review stretch, Job | The speech of a medium is found in regions; a transcript is made of segments and names the stretches it left out; each step of the work is a job. |
| 4 | Support: catalogues, audit, configuration | Model, Credential, Message | They decide who may ask, which model transcribes each language and how other services hear about the work. |

## Diagrams

![Domain model](./domain-model.svg)

![Simplified domain model](./domain-model-simple.svg)

## Entity dictionary

| Entity | Level | Definition | Key attributes | Omitted attributes and why |
| --- | --- | --- | --- | --- |
| Request | 1 | One ask for the text of one medium, from the API or from an order. | `uuid`, `reference`, `priority`, `source`, `status`, `stage`, `waiting_for`, `history`, `languages`, `failure` | Progress counters, media counters and times are in the [data model](../design/data-model/data-model.svg). Past its retention only a tombstone stays, to refuse its `request.uuid`. |
| Medium | 2 | The audio or video file at an HTTPS address. Only its audio is read, as one channel at 16 kHz. An order may come without its address: it is asked for with `media_requested` when the turn of the request comes and given with `provide_media`. | `url`, `host`, `content_type`, `duration_seconds` | The address is forgotten when the request closes; only the host stays. |
| Window | 2 | A stretch of about `WINDOW_SECONDS` of a medium, cut between regions, transcribed on its own. | `index`, `start_ms`, `end_ms`, `regions`, `status`, `words`, `review` | It is deleted once the result is assembled, or when its request ends otherwise. |
| Transcript | 2 | The result of a completed request. | `segments`, `words`, `sha256`, `bytes`, `models`, `review`, `expires_at` | |
| Region | 3 | A stretch of continuous speech, with the language heard in it. | `start_ms`, `end_ms`, `language` | It lives inside its window, not in a table of its own. |
| Segment | 3 | One line of the result: a start, an end, a text and a language. | `start_ms`, `end_ms`, `text`, `language` | |
| Review stretch | 3 | A stretch of the medium whose words the engine left out of the result, for someone to check: the speech model kept writing the same word or phrase there, the stretch was decoded again and it looped again. | `start_ms`, `end_ms`, `reason` | Not a table: a list in the window and in the transcript. `reason` has one value, `repetition`. |
| Job | 3 | One unit of work in the queue: order intake, plan, window, assembly, release or retention. | `type`, `status`, `attempts`, `available_at` | |
| Model | 4 | A speech model of the catalogue of the engine, with the languages it transcribes; one of them also identifies the language of each region. | name, languages, memory | The catalogue is configuration of the engine, not a table. |
| Credential | 4 | A service key or a token that names a requester and carries scopes. | id, scopes, expiry | Only the hash of a service key is kept, in a file. |
| Message | 4 | An order received (`transcribe_media`, `provide_media`, `cancel_transcription`) or an event published on the bus. | type, `uuid`, `fired_at` | Kept by the messaging library. |

## Business rules

| ID | Rule | Entities | Source |
| --- | --- | --- | --- |
| RN-001 | A repeated `request.uuid` creates no new work, also while the tombstone of its request is kept after its retention; one used by another requester is refused. | Request | `RequestsService.store`, `repeated`, `submitOrders` |
| RN-002 | Only HTTPS addresses without credentials, of an allowed host and outside private networks are read; the engine checks every resolved address again, and that a redirection of an allowed host stays on HTTPS and public addresses. | Medium | `MediaAddress.check`, `engine/speech_engine/media.py` |
| RN-003 | Languages are found region by region; one expected language fixes it, several narrow the choice. | Region | `engine/speech_engine/regions.py` |
| RN-004 | No segment mixes two languages; a secondary language without a model is left out and listed with `transcribed: false`; a medium none of whose languages has a model is rejected with `language_unsupported`. | Segment, Model | `PlanRunner`, `SegmentBuilder` |
| RN-005 | A medium without speech completes with no segments. | Request, Transcript | `PlanRunner`, `AssemblyRunner` |
| RN-006 | An engine that is full, does not answer or refuses the token of the service makes a job wait without spending an attempt; an engine that lost the medium reads it again. | Job | `EngineOutcomes`, `WindowRunner.prepareAgain` |
| RN-007 | A requester sees only its own requests, unless it holds `transcriptions:read_all`; any other request answers `404`. | Request, Credential | `RequestsService.visible` |
| RN-008 | A result exists from completion until `RESULT_RETENTION_HOURS` after it. | Transcript | `AssemblyRunner`, `RetentionRunner` |
| RN-009 | A cancellation that arrives before its request leaves the request canceled, with `transcription_canceled`, and the request creates no work when it arrives; one for a request past its retention does nothing. | Request, Message | `RequestLedger.cancel` |
| RN-010 | Every event names its request by `uuid` and `reference` only; a result larger than `EVENT_MAX_BYTES` travels in ordered parts, each with the fingerprint of the whole. | Message, Transcript | `TranscriptParts` |
| RN-011 | An event is published if and only if its change was saved. | Message | `EventOutbox` |
| RN-012 | A job that runs out of attempts fails its request and raises `notification_generated`. | Job, Request | `ServiceWorker` |
| RN-013 | With signature checks on, an unsigned, altered or foreign order is rejected; with encryption required, `media.url` in clear is rejected. | Message | `MessageGuard` |
| RN-014 | A cancellation applies only to a request still being worked on; a request that ended keeps its status and its result, and nothing is published. | Request, Transcript | `RequestLedger.cancel` |
| RN-015 | A service key removed from `AUTH_KEYS_FILE` stops being accepted without restarting. | Credential | `ServiceKeyStore` |
| RN-016 | The models come from configuration: `ENGINE_MODEL`, `ENGINE_LANGUAGE_MODEL`, `ENGINE_LANGUAGE_ROUTES` and `MODELS_FILE`. When no model is named to identify languages, Cohere Transcribe identifies them itself and any other main model gets `whisper-tiny`; a model that cannot identify languages (an `onnx-asr` or `prompted` adapter) named for it stops the engine at start-up. `LANGUAGE_CANDIDATES` names the languages to choose among when a request states none; one the engine cannot identify and transcribe also stops it. | Model | `engine/speech_engine/catalogue.py` (`select`, `Catalogue.candidates`) |
| RN-017 | Only `RequestLedger` changes the status of a request, and only from the status it read, in one statement that also writes the history. | Request | `RequestLedger.move` |
| RN-018 | A request ends `rejected` when only its requester can act (its address, its medium, its languages) and `failed` when the service could not finish it; `failure.side` says which. | Request | `FailureSides` |
| RN-019 | At most `WORKER_PIPELINE_REQUESTS` requests are worked on at once, and at most `WORKER_PREPARED_RESERVE` of them wait for their medium, are being prepared or wait for a slot; a queued request waits for its turn, one is let in per claimed plan, and a request whose medium was given is never held back. | Request, Job | `ServiceWorker.planCondition` |
| RN-020 | A repetition loop is a run where the same word, or the same group of up to four words, repeats at least `ENGINE_LOOP_REPEATS` times in a row (10 by default); words are compared without case, accents or punctuation. `0` turns the search off and `1` stops the engine at start. | Window, Review stretch | `engine/speech_engine/loops.py` (`find_loops`), `config.py` (`_loop_repeats`) |
| RN-021 | A piece of speech with a loop is decoded again in two parts, split where the first loop starts (in the middle when that is less than one second from an end of the piece). When neither part loops, their words replace those of the piece; when the loop comes back, its words are left out, the words before and after it are kept and its stretch is reported with `reason: repetition`. | Window, Review stretch | `SpeechEngine._without_loops`, `loops.py` (`split_point`, `without`) |
| RN-022 | A stretch left out never fails its request: the request completes, and the transcript, the JSON result and every part of `transcription_completed` list every stretch in `review`, in order of time; `review` is empty when nothing was left out, also with an engine that does not report it. | Transcript, Review stretch | `RequestLedger.windowDone`, `AssemblyRunner`, `RequestViews.result` |
| RN-023 | An option is never ignored. Every model of the catalogue declares the styles it writes (`transcript_modes`: `verbatim`, and `clean` for Cohere Transcribe 2.0 only) and the longest piece it takes (`clip_seconds`: 35 s for Cohere Transcribe 2.0, 30 s for the others). What a model of the request cannot do is refused with `option_unsupported`; only the `422` of the API tells `allowed`. Orders take both options. | Request | `engine/speech_engine/library.py`, `engine/speech_engine/catalogue.py:348`, `src/modules/requests/options-check.ts:22` |
| RN-023 | The medium of an order without `media.url` is asked for with `media_requested` only when the turn of its request comes; it is asked again after `MEDIA_REQUEST_TIMEOUT_MS`, up to `MEDIA_REQUEST_ATTEMPTS` times, and then the request fails with `media_unreachable`. When the address given stops opening the medium (`media_access_denied`), an order asks for a new one; a request of the API fails. | Request, Medium, Message | `MediaRequests`, `RequestLedger.askForMedium`, `renewMedium` |
| RN-024 | Of several `provide_media` for one request applied together, only the newest by `fired_at` counts; a refused address rejects only a request that waits for its medium, and an order for a request that does not wait for it changes nothing. | Medium, Message | `RequestsService.provideMedia`, `RequestLedger.giveMedia` |

## Lifecycles

State diagram of a request. `completed`, `rejected`, `failed` and `canceled` are final. `stage` and `waiting_for` say more within a status. Each transition names the use case that causes it.

![Lifecycle of a request](./entity-states/entity-states.svg)

![States of a request being worked on](./entity-states/entity-states-active.svg)

State diagram of a job of the queue.

![Lifecycle of a job](./entity-states/job-states.svg)

State diagram of a window of a request.

![Lifecycle of a window](./entity-states/window-states.svg)
