---
id: UC-003
name: transcribeMedium
title: Transcribir un medio
status: draft
origin: code
sourceOfTruth: code
---

# UC-003 Transcribir un medio — implementación

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | [Requisitos](../../../requirements/use-cases/transcribeMedium/README.md) | [Análisis](../../../analysis/use-cases/transcribeMedium/README.md) | [Diseño](../../../design/use-cases/transcribeMedium/README.md) | **Implementación** | [Pruebas](../../../implementation/use-cases/transcribeMedium/README.md#pruebas) |

Diseño: [README](../../../design/use-cases/transcribeMedium/README.md)

## Código

| Elemento | Tipo | Ubicación | Verificado |
| --- | --- | --- | --- |
| `PlanRunner` | ejecutor | `src/modules/transcription/plan.runner.ts:27` | sí |
| `WindowPlanner` | dominio | `src/modules/planning/window-planner.ts` | sí |
| `WindowRunner` | ejecutor | `src/modules/transcription/window.runner.ts:32` | sí |
| `EngineOutcomes` | dominio | `src/modules/transcription/engine-outcomes.ts:31`, `engine-alerts.ts:16` | sí |
| `AssemblyRunner` | ejecutor | `src/modules/transcription/assembly.runner.ts:28` | sí |
| `SegmentBuilder` | dominio | `src/modules/assembly/segment-builder.ts` | sí |
| `MediaReleaseRunner` | ejecutor | `src/modules/transcription/media-release.runner.ts:15` | sí |
| `EngineClient` | cliente | `src/modules/engine/engine.client.ts` | sí |
| Lectura del medio y comprobación de la dirección | motor | `engine/speech_engine/media.py` | sí |
| Regiones con habla y sus idiomas | motor | `engine/speech_engine/vad.py`, `engine/speech_engine/regions.py` | sí |
| Catálogo de modelos | motor | `engine/speech_engine/library.py`, `engine/speech_engine/catalogue.py` | sí |
| Adaptadores de los modelos | motor | `engine/speech_engine/models/` | sí |
| Huecos, hilos y lotes | motor | `engine/speech_engine/capacity.py`, `engine/speech_engine/admission.py` | sí |
| Interfaz HTTP del motor | motor | `engine/speech_engine/server.py` | sí |

## Pruebas

| Prueba | Cubre | Ubicación |
| --- | --- | --- |
| keeps every segment in one language and lists the languages of a multilingual medium | RN-003, RN-004 | `tests/integration/transcriptions.spec.ts:118` |
| leaves out a secondary language without a model, and fails a medium none of whose languages has one | RN-004, A1 | `tests/integration/transcriptions.spec.ts:139` |
| completes a medium without speech with no segments | RN-005, A2 | `tests/integration/transcriptions.spec.ts:158` |
| fails at once when the address no longer gives access, and retries when the medium cannot be reached for now | A1, A4 | `tests/integration/transcriptions.spec.ts:173` |
| waits without spending an attempt while the engine is full, and prepares the medium again when the engine lost it | RN-006, A3 | `tests/integration/transcriptions.spec.ts:186` |
| cuts between regions into windows of about the target length | flujo principal | `tests/unit/domain.spec.ts:12` |
| never mixes two languages in a segment and marks the ones not in the main language | RN-004 | `tests/unit/domain.spec.ts:45` |
| a medium with two languages is mapped region by region | RN-003 | `engine/tests/test_server.py:64` |
| every other model gets whisper tiny to identify languages | RF-003 | `engine/tests/test_catalogue.py:27` |
| a full engine refuses at once with 429 | RN-006 | `engine/tests/test_server.py:116` |
| tells at every step what the request is doing and what it waits for | A3 | `tests/integration/request-lifecycle.spec.ts:58` |
| waits for an operator, without failing the request nor spending attempts, while the engine refuses the token | RN-006, A3 | `tests/integration/request-lifecycle.spec.ts:123` |
| fails once, as a fault of the service, a result that does not fit in the events | A6 | `tests/integration/request-lifecycle.spec.ts:136` |
| lets queued requests into the pipeline, from the API and from orders, one per claim, while the prepared reserve and the pipeline have room | RN-019 | `tests/integration/transcriptions.spec.ts:256` |
| shares the slots between requests (window-scheduling) | RN-019 | `tests/integration/window-scheduling.spec.ts` |
| ends the request at once, with engine_rejected, when the engine refuses the call as not valid | A5 | `tests/unit/requests.spec.ts:90` |
| only waits for an engine that is not there, however long it lasts, and leaves no row of the call | RN-006, A3 | `tests/unit/engine-outage.spec.ts:63` |
| gives up on a call that keeps answering past its deadline, and keeps its row retrying | A4 | `tests/unit/engine-outage.spec.ts:89` |
| fails a process that keeps waiting past the ceiling instead of waiting for ever | A3 | `tests/unit/worker-limits.spec.ts:74` |
| a caller that goes away frees its download and is counted as abandoned | A4 | `engine/tests/test_server.py:208` |
| a reading may take only time in proportion to the length of the medium | A4 | `engine/tests/test_media.py:166` |
