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
| Requester, Ordering service | actor | Cancelan por HTTP o por orden. |
| Transcriptions API, Order consumer | boundary | Reciben la cancelación. |
| Request intake | control | Comprueba que quien llama pidió la solicitud, o aplica primero las cancelaciones de un lote. |
| Request ledger | control | El único sitio que cambia el estado de una solicitud; cierra su trabajo. |
| Request, Window, Job, Message | entity | Lo que la cancelación cambia u olvida, y su evento. Nunca borra una transcripción. |

## Colaboración

![Colaboración](./collaboration.svg)

## Caminos

| Camino de la especificación | Mensajes |
| --- | --- |
| Flujo principal | 1, 2, 3, 4, 5, 6, 7 |
| A1: por orden | 1b, 2b, 3, 4, 5, 6, 7 |
| A2, A5: ya terminada | 4 no cambia nada; no se publica nada |
| A3: antes que su orden | 4b crea la solicitud cancelada; 7 |
| A4: pasada su retención | 4 encuentra la lápida; nada |
| E3: otro solicitante | 3 ve que no es suya; `404` |

## Notas

El estado solo cambia si el estado leído sigue siendo el actual, en una sola sentencia, así que una cancelación y el final de una ventana nunca ganan las dos. Solo se cancela una solicitud en la que todavía se está trabajando; una que ya terminó (completada, rechazada, fallida, cancelada) se deja como está, con su resultado, y no se publica nada.
