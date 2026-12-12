---
title: Traceability
summary: Where each use case, business rule and engine behaviour lives in the code, and which tests cover it.
order: 10
---

# Traceability

This document points each requirement to the code that carries it out and the tests that cover it. The use cases and rules are those of [Use cases](../requirements/use-cases.md).

Paths are given from `src/` for the control plane and from `tests/` for its tests. The engine and its tests are under `engine/`.

## Use cases

| Requirement | Code | Tests |
|---|---|---|
| UC-1 Ask for a transcription | `modules/requests` | `integration/transcriptions.spec.ts`, `unit/requests.spec.ts` |
| UC-2 Transcribe a medium | `modules/transcription`, `modules/planning`, `modules/assembly`, `engine/` | `integration/transcriptions.spec.ts`, `unit/domain.spec.ts`, `engine/tests` |
| UC-3 Follow and read | `modules/requests/requests.service.ts`, `request.views.ts`, `modules/assembly/subtitle-formats.ts` | `integration/transcriptions.spec.ts`, `contract/openapi.spec.ts` |
| UC-4 Cancel | `modules/requests/request-ledger.ts` | `integration/transcriptions.spec.ts`, `integration/orders.spec.ts` |
| UC-5 Order and listen on the bus | `modules/orders`, `modules/events`, `modules/assembly/transcript-parts.ts` | `integration/orders.spec.ts`, `integration/publisher.spec.ts`, `contract/asyncapi.spec.ts` |
| UC-6 Operate | `modules/operations`, `modules/requests/engine-info.controller.ts`, `modules/worker/runners/retention.runner.ts` | `integration/worker.spec.ts`, `contract/openapi.spec.ts` |

## Business rules

| Rule | Code | Tests |
|---|---|---|
| BR-1 Idempotence by `request.uuid` | `modules/requests/requests.service.ts` | `integration/transcriptions.spec.ts`, `integration/orders.spec.ts` |
| BR-2 Media addresses | `modules/requests/media-address.ts`, `engine/speech_engine/media.py` | `unit/requests.spec.ts`, `unit/shared.spec.ts`, `engine/tests/test_media.py` |
| BR-3, BR-4 Languages | `modules/transcription/plan.runner.ts`, `modules/assembly/segment-builder.ts`, `engine/speech_engine/regions.py` | `integration/transcriptions.spec.ts`, `unit/domain.spec.ts`, `engine/tests/test_regions.py` |
| BR-5 No speech | `modules/transcription/plan.runner.ts`, `assembly.runner.ts` | `integration/transcriptions.spec.ts` |
| BR-6 Busy and lost engine | `modules/transcription/engine-outcomes.ts`, `window.runner.ts`, `modules/queue/base.worker.ts` | `integration/transcriptions.spec.ts`, `unit/requests.spec.ts` |
| BR-7 Own requests only | `modules/requests/requests.service.ts` | `integration/transcriptions.spec.ts` |
| BR-8 Result retention | `modules/transcription/assembly.runner.ts`, `modules/worker/runners/retention.runner.ts` | `integration/worker.spec.ts`, `integration/transcriptions.spec.ts` |
| BR-9 Orders in any order | `modules/requests/requests.service.ts` (`cancelOrder`) | `integration/orders.spec.ts` |
| BR-10 Light events | `types/events/event.types.ts`, `modules/requests/request-ledger.ts` | `contract/asyncapi.spec.ts` |
| BR-11 Events with their change | `modules/events/event-outbox.ts` | `integration/publisher.spec.ts`, `integration/transcriptions.spec.ts` |
| BR-12 Failed jobs | `modules/worker/service.worker.ts` | `integration/worker.spec.ts` |

## Other behaviour

| Behaviour | Code | Tests |
|---|---|---|
| Configuration per process | `config` | `unit/shared.spec.ts`, `unit/environment-example.spec.ts` |
| Service keys and tokens | `modules/auth` | `unit/auth.spec.ts` |
| Windows, segments and formats | `modules/planning/window-planner.ts`, `modules/assembly` | `unit/domain.spec.ts` |
| Catalogue of models, language model and routes (DEC-16, DEC-18, DEC-19) | `engine/speech_engine/library.py`, `catalogue.py` | `engine/tests/test_catalogue.py` |
| Adapters of the models and their weights | `engine/speech_engine/models` | `engine/tests/test_models.py` |
| Slots, threads and batch size (DEC-5) | `engine/speech_engine/capacity.py`, `admission.py` | `engine/tests/test_capacity.py` |
| The API of the engine | `engine/speech_engine/server.py` | `engine/tests/test_server.py` |

## Related documents

- [Use cases](../requirements/use-cases.md) states each case and rule.
- [Decisions](../design/decisions.md) states the decisions named in the last table.
- [Architecture](../design/architecture.md) describes the modules and the parts of the engine.
