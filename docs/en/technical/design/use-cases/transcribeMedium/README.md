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
| `WindowRunner`, `EngineOutcomes` | job runner | `src/modules/transcription/window.runner.ts`, `engine-outcomes.ts` |
| `AssemblyRunner`, `SegmentBuilder`, `TranscriptParts` | job runner, domain | `src/modules/transcription/assembly.runner.ts`, `src/modules/assembly/` |
| `MediaReleaseRunner` | job runner | `src/modules/transcription/media-release.runner.ts` |
| `EngineClient` | client | `src/modules/engine/engine.client.ts` |
| `speech_engine` | engine | `engine/speech_engine/` |

## Sequence

![Sequence](./sequence.svg)

## Contracts

| Operation | Input | Output | Errors |
| --- | --- | --- | --- |
| `POST /engine/v1/media` | `url`, `languages` | `media_id`, regions with their language, languages with shares | `422` unreadable or unsupported, `429` full |
| `POST /engine/v1/media/{id}/windows` | regions of one window | words with times, model of each language | `404 media_not_found`, `429` full |
| `DELETE /engine/v1/media/{id}` |  | `204` |  |

## Data touched

| Table or entity | Operation |
| --- | --- |
| `transcription.request` | update status, history, progress |
| `transcription.media_window` | insert, update, delete at the end |
| `transcription.transcript` | insert |
| `operations.process_queue` | insert and update jobs |
| `operations.webservice_log` | insert one row per call to the engine |
| `resilientmq.outbox_events` | insert events |
