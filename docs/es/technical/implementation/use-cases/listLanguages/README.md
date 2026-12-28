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
| `EngineInfoController.languages` | controlador | `src/modules/requests/engine-info.controller.ts:25` | sí |
| `EngineInfoController.read` | controlador | `src/modules/requests/engine-info.controller.ts:49` | sí |
| `EngineClient.capacity` | cliente | `src/modules/engine/engine.client.ts:186` | sí |
| Ruta de capacidad del motor (`_capacity`) | motor | `engine/speech_engine/server.py:134` | sí |
| `Catalogue.shares` | motor | `engine/speech_engine/catalogue.py:320` | sí |

## Pruebas

| Prueba | Cubre | Ubicación |
| --- | --- | --- |
| tells the languages it transcribes and the capacity of the engine | S1, flujo principal | `tests/integration/transcriptions.spec.ts:675` |
| each model answers for the languages it transcribes here | S2, paso 2 | `engine/tests/test_catalogue.py:114` |
| languages can be sent to another model | S3, RN-016 | `engine/tests/test_catalogue.py:44` |
| la protección de las rutas de la API: `401` y `429`, probada con la lista de solicitudes | E1 | `tests/integration/rate-limits.spec.ts:51` |
| Sin prueba automática de la lista con el motor ausente | E2 | — |
