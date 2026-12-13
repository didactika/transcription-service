---
id: UC-007
name: listLanguages
title: Consultar los idiomas
status: draft
origin: code
sourceOfTruth: code
---

# UC-007 Consultar los idiomas — implementación

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | [Requisitos](../../../requirements/use-cases/listLanguages/README.md) | [Análisis](../../../analysis/use-cases/listLanguages/README.md) | [Diseño](../../../design/use-cases/listLanguages/README.md) | **Implementación** | [Pruebas](../../../implementation/use-cases/listLanguages/README.md#pruebas) |

Diseño: [README](../../../design/use-cases/listLanguages/README.md)

## Código

| Elemento | Tipo | Ubicación | Verificado |
| --- | --- | --- | --- |
| `EngineInfoController.languages` | controlador | `src/modules/requests/engine-info.controller.ts:21` | sí |
| `EngineInfoController.read` | controlador | `src/modules/requests/engine-info.controller.ts:41` | sí |
| `EngineClient` | cliente | `src/modules/engine/engine.client.ts` | sí |
| Ruta de capacidad del motor | motor | `engine/speech_engine/server.py:50` | sí |

## Pruebas

| Prueba | Cubre | Ubicación |
| --- | --- | --- |
| tells the languages it transcribes and the capacity of the engine | flujo principal | `tests/integration/transcriptions.spec.ts:316` |
| each model answers for the languages it transcribes here | flujo principal | `engine/tests/test_catalogue.py:97` |
