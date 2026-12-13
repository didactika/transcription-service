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
| `EngineInfoController.languages` | ruta HTTP | `src/modules/requests/engine-info.controller.ts` |
| `EngineClient.capacity` | cliente | `src/modules/engine/engine.client.ts` |

## Secuencia

![Secuencia](./sequence.svg)

## Contratos

| Operación | Entrada | Salida | Errores |
| --- | --- | --- | --- |
| `GET /v1/languages` |  | `200` `items` con `code` y `model` | `401`, `403`, `503 engine_unavailable` |

## Datos que toca

| Tabla o entidad | Operación |
| --- | --- |
| `operations.webservice_log` | inserta la llamada al motor |
