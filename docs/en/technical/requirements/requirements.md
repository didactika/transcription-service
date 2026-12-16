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
| RF-003 | The operator chooses the speech model, the model that identifies languages and a model per language, from a catalogue of Cohere Transcribe, Whisper, Parakeet, Canary and other models. | Must | `engine/speech_engine/catalogue.py`, `library.py` | UC-003 |
| RF-004 | A requester can read the status, what the request is doing or waiting for, the history, languages and progress of a request and list its requests by status or `reference`, page by page. | Must | `RequestsService.get`, `list` | UC-004 |
| RF-005 | A requester can read the result as JSON, with words when asked for, as WebVTT, as SubRip or as text. | Must | `RequestsService.result`, `SubtitleFormats` | UC-005 |
| RF-006 | Another service can ask for a transcription and cancel it with the orders `transcribe_media` and `cancel_transcription` on the message bus. | Must | `OrderSubscriberService` | UC-002, UC-006 |
| RF-007 | The service publishes `transcription_started`, `language_detected`, `transcription_completed`, `transcription_failed`, `transcription_canceled` and `notification_generated`. | Must | `EventOutbox`, `EventPublisherService` | UC-002, UC-008 |
| RF-008 | A request still being worked on can be canceled over HTTP or by order; its work stops and what it left is forgotten. A request that already ended keeps its status and its result. | Must | `RequestLedger.cancel` | UC-006 |
| RF-009 | A requester can read the languages the service transcribes and the model of each. | Should | `EngineInfoController.languages` | UC-007 |
| RF-010 | The operator can read health, the queue, metrics as JSON or Prometheus text, and the capacity of the engine. | Must | `OperationsController`, `EngineInfoController.capacity` | UC-008 |
| RF-011 | The service deletes results, requests, jobs, call logs, audit entries, messages and metrics past their retention; a deleted request leaves a tombstone that refuses its `request.uuid` until `RETENTION_TOMBSTONE_DAYS`. | Must | `RetentionRunner` | UC-008 |
| RF-012 | The operator can create service keys and the keys that sign and seal messages with the `keys` command. | Must | `main.keys` | UC-009 |

## Non-functional

| ID | Quality attribute | Requirement | Measure | Priority |
| --- | --- | --- | --- | --- |
| RNF-001 | Performance | The model is the only bottleneck. | Without a model, the control plane handled about 650 hours of audio per hour of clock: 40 requests of a 192-second medium at once completed in 11.9 s on a workstation with 32 cores | Must |
| RNF-002 | Reliability | A crash repeats at most the windows that were running, and no work is done twice. | Worker and engine killed during 12 transcriptions: all 12 completed with one result and one `transcription_completed` each | Must |
| RNF-003 | Capacity | The engine never runs out of memory; it admits work by slots within `ENGINE_MEMORY_SHARE` and answers `429` when full. | `engine/speech_engine/capacity.py`, `admission.py` | Must |
| RNF-004 | Security | The service reads no address it may not read and the engine has no public port. | Address checks in the API and the engine; engine reachable only with its token on the internal network | Must |
| RNF-005 | Security | Every route but health needs a service key or a token with its scope. | `AuthGuard`, `@RequireScope` | Must |
| RNF-006 | Security | Messages can be signed, checked and have fields sealed, each separately and only when configured. | `EVENT_SIGNING_KEY_FILE`, `EVENT_SIGNATURE_CHECK`, `EVENT_ENCRYPTION_CHECK` | Should |
| RNF-007 | Privacy | The address of a medium is forgotten when its request closes, results are deleted after `RESULT_RETENTION_HOURS` and the audit log never holds content or credentials. | `RequestLedger`, `RetentionRunner`, `AuditService` | Must |
| RNF-008 | Operability | Each process validates only the variables it reads and stops at start with every problem listed. | `src/config/environment.validator.ts` | Must |
| RNF-009 | Interoperability | The HTTP API follows OpenAPI 3.1 and the messages AsyncAPI 3.0, and the tests check the service against both. | `docs/api/openapi.yaml`, `docs/api/asyncapi.yaml`, `tests/contract/` | Must |
