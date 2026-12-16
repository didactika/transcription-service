---
id: UC-003
name: transcribeMedium
title: Transcribir un medio
status: draft
origin: code
sourceOfTruth: code
---

# UC-003 Transcribir un medio — realización de análisis

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | [Requisitos](../../../requirements/use-cases/transcribeMedium/README.md) | **Análisis** | [Diseño](../../../design/use-cases/transcribeMedium/README.md) | [Implementación](../../../implementation/use-cases/transcribeMedium/README.md) | [Pruebas](../../../implementation/use-cases/transcribeMedium/README.md#pruebas) |

Requisitos: [README](../../../requirements/use-cases/transcribeMedium/README.md)

## Clases participantes

| Clase | Estereotipo | Responsabilidad |
| --- | --- | --- |
| Worker | boundary | Toma los trabajos de la cola y pasa cada tipo a su ejecutor. |
| Plan runner | control | Hace preparar el medio y planifica las ventanas. |
| Window planner | control | Corta las regiones en ventanas entre pausas. |
| Window runner | control | Hace transcribir una ventana y guarda sus palabras. |
| Assembly runner, Segment builder | control | Unen las palabras en segmentos y guardan el resultado. |
| Speech engine | boundary | Lee el audio, encuentra regiones e idiomas y ejecuta los modelos. |
| Request, Window, Transcript | entity | Lo que se guarda en cada paso. |

## Colaboración

![Colaboración](./collaboration.svg)

## Notas

Cada ejecutor cambia el estado de la solicitud en la misma sentencia que lo comprueba, así que un trabajo que llega después de que su solicitud terminara no hace nada y se omite con su motivo (`details.skippedReason`). El motor admite trabajo por huecos y por un presupuesto de memoria y responde `429` en lugar de quedarse sin memoria.
