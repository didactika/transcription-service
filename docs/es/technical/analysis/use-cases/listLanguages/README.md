---
id: UC-007
name: listLanguages
title: Consultar los idiomas
status: draft
origin: code
sourceOfTruth: code
---

# UC-007 Consultar los idiomas — realización de análisis

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | [Requisitos](../../../requirements/use-cases/listLanguages/README.md) | **Análisis** | [Diseño](../../../design/use-cases/listLanguages/README.md) | [Implementación](../../../implementation/use-cases/listLanguages/README.md) | [Pruebas](../../../implementation/use-cases/listLanguages/README.md#pruebas) |

Requisitos: [README](../../../requirements/use-cases/listLanguages/README.md)

## Clases participantes

| Clase | Estereotipo | Responsabilidad |
| --- | --- | --- |
| Languages API | boundary | Responde la lista. |
| Engine client | control | Llama al motor. |
| Speech engine | boundary | Conoce sus modelos. |
| Model | entity | Un modelo del catálogo y sus idiomas. |

## Colaboración

![Colaboración](./collaboration.svg)

## Notas

La lista se lee del motor en cada llamada, así que siempre coincide con los modelos que ejecuta.
