---
id: UC-006
name: cancelTranscription
title: Cancelar una transcripción
status: draft
origin: code
sourceOfTruth: code
---

# UC-006 Cancelar una transcripción — realización de análisis

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | [Requisitos](../../../requirements/use-cases/cancelTranscription/README.md) | **Análisis** | [Diseño](../../../design/use-cases/cancelTranscription/README.md) | [Implementación](../../../implementation/use-cases/cancelTranscription/README.md) | [Pruebas](../../../implementation/use-cases/cancelTranscription/README.md#pruebas) |

Requisitos: [README](../../../requirements/use-cases/cancelTranscription/README.md)

## Clases participantes

| Clase | Estereotipo | Responsabilidad |
| --- | --- | --- |
| Transcriptions API, Order consumer | boundary | Reciben la cancelación. |
| Request ledger | control | El único sitio que cambia el estado de una solicitud. |
| Request, Window, Job | entity | Lo que la cancelación cambia u olvida. Nunca borra un resultado. |

## Colaboración

![Colaboración](./collaboration.svg)

## Notas

El estado solo cambia si el estado leído sigue siendo el actual, en una sola sentencia, así que una cancelación y el final de una ventana nunca ganan las dos. Solo se cancela una solicitud en la que todavía se está trabajando; una que ya terminó (completada, rechazada, fallida, cancelada) se deja como está, con su resultado, y no se publica nada.
