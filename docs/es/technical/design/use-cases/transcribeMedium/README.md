---
id: UC-003
name: transcribeMedium
title: Transcribir un medio
status: draft
origin: code
sourceOfTruth: code
---

# UC-003 Transcribir un medio — realización de diseño

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | [Requisitos](../../../requirements/use-cases/transcribeMedium/README.md) | [Análisis](../../../analysis/use-cases/transcribeMedium/README.md) | **Diseño** | [Implementación](../../../implementation/use-cases/transcribeMedium/README.md) | [Pruebas](../../../implementation/use-cases/transcribeMedium/README.md#pruebas) |

Análisis: [README](../../../analysis/use-cases/transcribeMedium/README.md)

## Elementos

| Elemento de diseño | Tipo | Destino en el código |
| --- | --- | --- |
| `PlanRunner` | ejecutor | `src/modules/transcription/plan.runner.ts` |
| `WindowPlanner` | dominio | `src/modules/planning/window-planner.ts` |
| `WindowRunner`, `EngineOutcomes` | ejecutor | `src/modules/transcription/window.runner.ts`, `engine-outcomes.ts` |
| `AssemblyRunner`, `SegmentBuilder`, `TranscriptParts` | ejecutor, dominio | `src/modules/transcription/assembly.runner.ts`, `src/modules/assembly/` |
| `MediaReleaseRunner` | ejecutor | `src/modules/transcription/media-release.runner.ts` |
| `EngineClient` | cliente | `src/modules/engine/engine.client.ts` |
| `speech_engine` | motor | `engine/speech_engine/` |

## Secuencia

![Secuencia](./sequence.svg)

## Contratos

| Operación | Entrada | Salida | Errores |
| --- | --- | --- | --- |
| `POST /engine/v1/media` | `url`, `languages` | `media_id`, regiones con su idioma, idiomas con su proporción | `422` ilegible o no admitido, `429` lleno |
| `POST /engine/v1/media/{id}/windows` | regiones de una ventana | palabras con tiempos, modelo de cada idioma | `404 media_not_found`, `429` lleno |
| `DELETE /engine/v1/media/{id}` |  | `204` |  |

## Datos que toca

| Tabla o entidad | Operación |
| --- | --- |
| `transcription.request` | actualiza estado, historial y progreso |
| `transcription.media_window` | inserta, actualiza y borra al final |
| `transcription.transcript` | inserta |
| `operations.process_queue` | inserta y actualiza trabajos |
| `operations.webservice_log` | inserta una fila por llamada al motor |
| `resilientmq.outbox_events` | inserta eventos |
