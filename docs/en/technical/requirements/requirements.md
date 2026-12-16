---
id: RQ
status: draft
origin: code
sourceOfTruth: code
---

# Requirements catalogue

## Functional

| ID | Requirement | Priority | Origin | Use cases |
| --- | --- | --- | --- | --- |
| RF-001 | A requester can ask for the transcription of a medium at an HTTPS address, with its own `request.uuid`, a `reference`, a priority, the expected languages and the shape of the segments. | Must | `TranscriptionsController.create` | UC-001 |
| RF-002 | The service finds the speech of a medium and its language region by region, transcribes it in windows that run in parallel, and assembles segments that never mix two languages. | Must | `PlanRunner`, `WindowRunner`, `AssemblyRunner` | UC-003 |
| RF-003 | The operator chooses the speech model, the model that identifies languages and a model per language, from a catalogue of Cohere Transcribe, Whisper, Parakeet, Canary and other models; without a choice, Cohere Transcribe identifies languages itself and any other main model gets Whisper tiny. | Must | `engine/speech_engine/catalogue.py`, `library.py` | UC-003 |
| RF-004 | A requester can read the status, what the request is doing or waiting for, the history, languages and progress of a request and list its requests by status or `reference`, page by page. | Must | `RequestsService.get`, `list` | UC-004 |
| RF-005 | A requester can read the result as JSON, with words when asked for and the stretches left out for review, as WebVTT, as SubRip or as text. | Must | `RequestsService.result`, `RequestViews.result`, `SubtitleFormats` | UC-005 |
| RF-006 | Another service can ask for a transcription, give the address of its medium and cancel it with the orders `transcribe_media`, `provide_media` and `cancel_transcription` on the message bus. | Must | `OrderSubscriberService`, `OrderIntakeRunner` | UC-002, UC-006 |
| RF-007 | The service publishes `media_requested`, `transcription_started`, `language_detected`, `transcription_completed`, `transcription_failed`, `transcription_canceled` and `notification_generated`. | Must | `EventOutbox`, `EventPublisherService` | UC-002, UC-003, UC-008 |
| RF-008 | A request still being worked on can be canceled over HTTP or by order; its work stops and what it left is forgotten. A request that already ended keeps its status and its result. | Must | `RequestLedger.cancel` | UC-006 |
| RF-009 | A requester can read the languages the service transcribes and the model of each. | Should | `EngineInfoController.languages` | UC-007 |
| RF-010 | The operator can read health, the queue, metrics as JSON or Prometheus text, the capacity of the engine and how its slots are shared between requests. | Must | `OperationsController`, `EngineInfoController.capacity` | UC-008 |
| RF-011 | The service deletes results, requests, jobs, call logs, audit entries, messages and metrics past their retention; a deleted request leaves a tombstone that refuses its `request.uuid` until `RETENTION_TOMBSTONE_DAYS`. | Must | `RetentionRunner` | UC-008 |
| RF-012 | The operator can create service keys and the keys that sign and seal messages with the `keys` command. | Must | `main.keys` | UC-009 |
| RF-013 | The engine finds the repetition loops of the speech model, decodes a piece with a loop again in two parts, and leaves out what loops again; the result lists every stretch left out in `review`, the request still completes, and the engine counts the loops found, recovered and cut. | Must | `SpeechEngine._without_loops`, `engine/speech_engine/loops.py`, `AssemblyRunner` | UC-003, UC-005, UC-002 |
| RF-014 | An order may leave out the address of its medium: the service asks for it with `media_requested` when the turn of the request comes, takes it from `provide_media`, asks again when it does not come in time or stops opening the medium, and fails the request when the questions run out. | Must | `MediaRequests`, `RequestsService.provideMedia`, `RequestLedger.giveMedia` | UC-002, UC-003 |
| RF-015 | A requester can read the OpenAPI and AsyncAPI documents of the deployment, as JSON or YAML. | Should | `ContractsController` | UC-010 |

## Non-functional

| ID | Quality attribute | Requirement | Measure | Priority |
| --- | --- | --- | --- | --- |
| RNF-001 | Performance | The model is the only bottleneck. | Without a model, the control plane handled about 650 hours of audio per hour of clock: 40 requests of a 192-second medium at once completed in 11.9 s on a workstation with 32 cores | Must |
| RNF-002 | Reliability | A crash repeats at most the windows that were running, and no work is done twice. | Worker and engine killed during 12 transcriptions: all 12 completed with one result and one `transcription_completed` each | Must |
| RNF-003 | Capacity | The engine never runs out of memory; it admits work by slots within `ENGINE_MEMORY_SHARE` and answers `429` when full. | `engine/speech_engine/capacity.py`, `admission.py` | Must |
| RNF-004 | Security | The service reads no address it may not read and the engine has no public port. | Address checks in the API and the engine; engine reachable only with its token on the internal network | Must |
| RNF-005 | Security | Every route but health needs a service key or a token with its scope; requests are limited per identity and failed authentications per address. | `AuthGuard`, `@RequireScope`, `RequestLimiter` | Must |
| RNF-006 | Security | Messages can be signed, checked and have fields sealed, each separately and only when configured. | `EVENT_SIGNING_KEY_FILE`, `EVENT_SIGNATURE_CHECK`, `EVENT_ENCRYPTION_CHECK` | Should |
| RNF-007 | Privacy | The address of a medium is forgotten when its request closes, results are deleted after `RESULT_RETENTION_HOURS` and the audit log never holds content or credentials. | `RequestLedger`, `RetentionRunner`, `AuditService` | Must |
| RNF-008 | Operability | Each process validates only the variables it reads and stops at start with every problem listed. | `src/config/environment.validator.ts` | Must |
| RNF-009 | Interoperability | The HTTP API follows OpenAPI 3.1 and the messages AsyncAPI 3.0, and the tests check the service against both. | `docs/api/openapi.yaml`, `docs/api/asyncapi.yaml`, `tests/contract/` | Must |
| RNF-010 | Accuracy | A repetition loop of the speech model never reaches the result as text; real repetitions of a speaker are kept. | `ENGINE_LOOP_REPEATS` 10 by default: a word said eight times passes, the same word twenty times is a loop (`engine/tests/test_loops.py`) | Must |
