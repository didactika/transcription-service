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
| `WindowRunner` | ejecutor | `src/modules/transcription/window.runner.ts:25` | sí |
| `EngineOutcomes` | dominio | `src/modules/transcription/engine-outcomes.ts` | sí |
| `AssemblyRunner` | ejecutor | `src/modules/transcription/assembly.runner.ts:25` | sí |
| `SegmentBuilder` | dominio | `src/modules/assembly/segment-builder.ts` | sí |
| `MediaReleaseRunner` | ejecutor | `src/modules/transcription/media-release.runner.ts:14` | sí |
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
| keeps every segment in one language and lists the languages of a multilingual medium | RN-003, RN-004 | `tests/integration/transcriptions.spec.ts:110` |
| leaves out a secondary language without a model, and fails a medium none of whose languages has one | RN-004, A1 | `tests/integration/transcriptions.spec.ts:131` |
| completes a medium without speech with no segments | RN-005, A2 | `tests/integration/transcriptions.spec.ts:150` |
| fails at once when the address no longer gives access, and retries when the medium cannot be reached for now | A1, A4 | `tests/integration/transcriptions.spec.ts:165` |
| waits without spending an attempt while the engine is full, and prepares the medium again when the engine lost it | RN-006, A3 | `tests/integration/transcriptions.spec.ts:178` |
| cuts between regions into windows of about the target length | flujo principal | `tests/unit/domain.spec.ts:12` |
| never mixes two languages in a segment and marks the ones not in the main language | RN-004 | `tests/unit/domain.spec.ts:45` |
| a medium with two languages is mapped region by region | RN-003 | `engine/tests/test_server.py:61` |
| every other model gets whisper tiny to identify languages | RF-003 | `engine/tests/test_catalogue.py:27` |
| a full engine refuses at once with 429 | RN-006 | `engine/tests/test_server.py:113` |
