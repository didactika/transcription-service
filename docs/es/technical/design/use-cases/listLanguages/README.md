---
id: UC-007
name: listLanguages
title: Consultar los idiomas
status: draft
origin: code
sourceOfTruth: code
---

# UC-007 Consultar los idiomas — realización de diseño

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | [Requisitos](../../../requirements/use-cases/listLanguages/README.md) | [Análisis](../../../analysis/use-cases/listLanguages/README.md) | **Diseño** | [Implementación](../../../implementation/use-cases/listLanguages/README.md) | [Pruebas](../../../implementation/use-cases/listLanguages/README.md#pruebas) |

Análisis: [README](../../../analysis/use-cases/listLanguages/README.md)

## Elementos

| Elemento de diseño | Tipo | Destino en el código |
| --- | --- | --- |
| `EngineInfoController.languages`, `read` | ruta HTTP | `src/modules/requests/engine-info.controller.ts` |
| `EngineClient.capacity` | cliente | `src/modules/engine/engine.client.ts` |
| `GET /engine/v1/capacity`, `Catalogue.shares` | motor | `engine/speech_engine/server.py`, `catalogue.py` |

## Secuencia

![Secuencia](./sequence.svg)

## Contratos

| Operación | Entrada | Salida | Errores |
| --- | --- | --- | --- |
| `GET /v1/languages` |  | `200` `items`, cada uno con `language` y `model`, por orden alfabético | `401`, `403`, `429`, `503 engine_unavailable` |
| `GET /engine/v1/capacity` |  | huecos, carriles, hilos, tamaño de lote, presupuesto de memoria, modelos con sus idiomas | `401` |

## Datos que toca

| Tabla o entidad | Operación |
| --- | --- |
| ninguna | la llamada al motor para pedir su capacidad no se registra; solo actualiza los huecos a los que el cliente envía llamadas |
