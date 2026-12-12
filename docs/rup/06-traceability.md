# Traceability

| Requirement | Code | Tests |
|---|---|---|
| UC-1 Ask for a transcription | `modules/requests` | `integration/transcriptions.spec.ts`, `unit/requests.spec.ts` |
| UC-2 Transcribe a medium | `modules/transcription`, `modules/planning`, `modules/assembly`, `engine/` | `transcriptions.spec.ts`, `unit/domain.spec.ts`, `engine/tests` |
| UC-3 Follow and read | `requests.service.ts`, `request.views.ts`, `subtitle-formats.ts` | `transcriptions.spec.ts`, `contract/openapi.spec.ts` |
| UC-4 Cancel | `request-ledger.ts` | `transcriptions.spec.ts`, `integration/orders.spec.ts` |
| UC-5 Orders and events | `modules/orders`, `modules/events`, `transcript-parts.ts` | `orders.spec.ts`, `publisher.spec.ts`, `contract/asyncapi.spec.ts` |
| UC-6 Operate | `modules/operations`, `engine-info.controller.ts`, `retention.runner.ts` | `worker.spec.ts`, `contract/openapi.spec.ts` |
| BR-1 Idempotence by `request.uuid` | `requests.service.ts` | `transcriptions.spec.ts`, `orders.spec.ts` |
| BR-2 Media addresses | `media-address.ts`, `engine/speech_engine/media.py` | `unit/requests.spec.ts`, `engine/tests` |
| BR-3, BR-4 Languages | `plan.runner.ts`, `segment-builder.ts`, `engine/speech_engine/regions.py` | `transcriptions.spec.ts`, `domain.spec.ts`, `engine/tests` |
| BR-5 No speech | `plan.runner.ts`, `assembly.runner.ts` | `transcriptions.spec.ts` |
| BR-6 Busy and lost engine | `engine-outcomes.ts`, `window.runner.ts`, `base.worker.ts` | `transcriptions.spec.ts`, `unit/requests.spec.ts` |
| BR-7 Own requests only | `requests.service.ts` | `transcriptions.spec.ts` |
| BR-8 Result retention | `assembly.runner.ts`, `retention.runner.ts` | `worker.spec.ts`, `transcriptions.spec.ts` |
| BR-9 Orders in any order | `requests.service.ts` (`cancelOrder`) | `orders.spec.ts` |
| BR-10 Light events | `event.types.ts`, `request-ledger.ts` | `contract/asyncapi.spec.ts` |
| BR-11 Events with their change | `event-outbox.ts` | `publisher.spec.ts`, `transcriptions.spec.ts` |
| BR-12 Failed jobs | `service.worker.ts` | `worker.spec.ts` |
| Configuration per runtime | `config` | `unit/shared.spec.ts` |
