---
id: UC-003
name: transcribeMedium
title: Transcribe a medium
status: draft
origin: code
sourceOfTruth: code
---

# UC-003 Transcribe a medium — design realization

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | [Requirements](../../../requirements/use-cases/transcribeMedium/README.md) | [Analysis](../../../analysis/use-cases/transcribeMedium/README.md) | **Design** | [Implementation](../../../implementation/use-cases/transcribeMedium/README.md) | [Tests](../../../implementation/use-cases/transcribeMedium/README.md#tests) |

Analysis: [README](../../../analysis/use-cases/transcribeMedium/README.md)

## Elements

| Design element | Kind | Code target |
| --- | --- | --- |
| `PlanRunner` | job runner | `src/modules/transcription/plan.runner.ts` |
| `WindowPlanner` | domain | `src/modules/planning/window-planner.ts` |
| `WindowRunner`, `EngineOutcomes`, `EngineAlerts` | job runner, service | `src/modules/transcription/window.runner.ts`, `engine-outcomes.ts`, `engine-alerts.ts` |
| `RequestLedger`, `FailureSides`, `SkipReasons` | ledger | `src/modules/requests/request-ledger.ts`, `failure-sides.ts`, `src/modules/transcription/skip-reasons.ts` |
| `AssemblyRunner`, `SegmentBuilder`, `TranscriptParts` | job runner, domain | `src/modules/transcription/assembly.runner.ts`, `src/modules/assembly/` |
| `MediaReleaseRunner` | job runner | `src/modules/transcription/media-release.runner.ts` |
| `EngineClient` | client | `src/modules/engine/engine.client.ts` |
| `speech_engine` | engine | `engine/speech_engine/` |

## Sequence

![Sequence](./sequence.svg)

## Contracts

| Operation | Input | Output | Errors |
| --- | --- | --- | --- |
| `POST /engine/v1/media` | `url`, `languages` | `media_id`, regions with their language, languages with shares | `400` or `422` unreadable or unsupported, `401` token refused, `429` full, `499 client_gone` when the caller hung up |
| `POST /engine/v1/media/{id}/windows` | regions of one window | words with times, model of each language, `review`: stretches left out after a repetition loop | `404 media_not_found`, `401` token refused, `429` full |
| `DELETE /engine/v1/media/{id}` |  | `204` |  |

## Data touched

| Table or entity | Operation |
| --- | --- |
| `transcription.request` | update status, `stage`, `waiting_for`, history, progress |
| `transcription.media_window` | insert, update, delete at the end |
| `transcription.transcript` | insert |
| `operations.process_queue` | insert and update jobs |
| `operations.engine_call` | one row per call to the engine: `started` right before it is sent, then `completed`, `retrying` or `failed`; put back when the answer is not an attempt |
| `resilientmq.outbox_events` | insert events |
