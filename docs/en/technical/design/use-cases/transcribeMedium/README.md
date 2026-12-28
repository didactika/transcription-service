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
| `ServiceWorker.planCondition`, `windowCondition`, `EngineScheduling` | worker | `src/modules/worker/service.worker.ts`, `src/modules/engine/engine-scheduling.ts` |
| `PlanRunner` | job runner | `src/modules/transcription/plan.runner.ts` |
| `MediaRequests` | media | `src/modules/transcription/media-requests.ts` |
| `WindowPlanner` | domain | `src/modules/planning/window-planner.ts` |
| `WindowRunner`, `EngineOutcomes`, `EngineAlerts` | job runner, service | `src/modules/transcription/window.runner.ts`, `engine-outcomes.ts`, `engine-alerts.ts` |
| `RequestLedger`, `FailureSides`, `SkipReasons` | ledger | `src/modules/requests/request-ledger.ts`, `failure-sides.ts`, `src/modules/transcription/skip-reasons.ts` |
| `AssemblyRunner`, `SegmentBuilder`, `TranscriptParts` | job runner, domain | `src/modules/transcription/assembly.runner.ts`, `src/modules/assembly/` |
| `MediaReleaseRunner` | job runner | `src/modules/transcription/media-release.runner.ts` |
| `EngineClient` | client | `src/modules/engine/engine.client.ts` |
| `EngineCallOptions.of` (the options the calls carry: only those set) | options | `src/modules/engine/engine-call-options.ts` |
| `Catalogue.check` (options a model cannot do: `422 option_unsupported`) | engine | `engine/speech_engine/catalogue.py` |
| `SpeechEngine.prepare`, `transcribe`, `_without_loops` | engine | `engine/speech_engine/engine.py` |
| `find_loops`, `split_point`, `without` | engine | `engine/speech_engine/loops.py` |
| `media`, `vad`, `regions`, `catalogue`, `models`, `capacity`, `admission`, `server` | engine | `engine/speech_engine/` |

## Sequence

### The plan

![The plan](./sequence.svg)

### The windows

![The windows](./sequence-windows.svg)

### The assembly

![The assembly](./sequence-assembly.svg)

## Contracts

| Operation | Input | Output | Errors |
| --- | --- | --- | --- |
| `POST /engine/v1/media` | `url`, `languages` | `media_id`, `duration_ms`, `speech_ms`, regions with their language, languages with shares | `400 invalid_request`; a `4xx` with the code of the medium (`media_host_not_allowed`, `media_access_denied`, `media_unsupported`, `media_too_long`, `media_unreachable`); `401` token refused; `429 engine_full`; `499 client_gone` when the caller hung up; `500 engine_error` |
| `POST /engine/v1/media/{id}/windows` | `regions` of one window: `start_ms`, `end_ms`, `language` | `words` with times from the start of the medium, `models` (model of each language), `review`: `[{start_ms, end_ms, reason: "repetition"}]` for the stretches left out after a repetition loop, `[]` when none | `400 invalid_request`, `401` token refused, `404 media_not_found`, `422 language_unsupported`, `429 engine_full`, `499 client_gone`, `500 engine_error` |
| `DELETE /engine/v1/media/{id}` |  | `204` | `401` |
| `GET /metrics` of the engine |  | `speech_engine_loops_found_total`, `speech_engine_loops_recovered_total`, `speech_engine_loops_cut_total` and the other counters | `401` |
| `<namespace>.media_requested`, `language_detected`, `transcription_started`, `transcription_completed`, `transcription_failed`, `notification_generated` | see [UC-002](../orderTranscription/README.md) |  |  |

## Data touched

| Table or entity | Operation |
| --- | --- |
| `transcription.request` | update status, `stage`, `waiting_for`, history, media counters, progress; address forgotten at the end |
| `transcription.media_window` | insert `PENDING`; update `RUNNING`, back to `PENDING`, `DONE` with `words`, `models` and `review`; delete at the end |
| `transcription.transcript` | insert with `segments`, `words`, `sha256`, `bytes`, `review`, `models`, `compute_ms`, `expires_at` |
| `operations.process_queue` | insert and update `TRANSCRIPTION_PLAN`, `TRANSCRIPTION_WINDOW`, `TRANSCRIPTION_ASSEMBLY`, `MEDIA_RELEASE`; skip those of a request that ended |
| `operations.engine_call` | one row per call to the engine: `started` right before it is sent, then `completed`, `retrying` or `failed`; put back when the answer is not an attempt |
| `resilientmq.outbox_events` | insert events |
| Engine cache | the audio of the medium, deleted on release or after `ENGINE_CACHE_TTL_SECONDS` |
