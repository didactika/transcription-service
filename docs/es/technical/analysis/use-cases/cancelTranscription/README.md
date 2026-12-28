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
| Solicitante, Servicio que ordena | actor | Cancelan por HTTP o por orden. |
| API de transcripciones, Consumidor de órdenes | boundary | Reciben la cancelación. |
| RequestController | control | Comprueba que quien llama pidió la solicitud, o aplica primero las cancelaciones de un lote. |
| Registro de solicitudes | control | El único sitio que cambia el estado de una solicitud; cierra su trabajo. |
| Request, Window, Job, Message | entity | Lo que la cancelación cambia u olvida, y su evento. Nunca borra una transcripción. |

## Colaboración

![Colaboración](./collaboration.svg)

## Caminos

| Camino de la especificación | Mensajes |
| --- | --- |
| Flujo principal | 1 a 7 |
| A1: por orden | 1b, 2b |
| A2: ya terminada; A5: cancelada a la vez | 4a no encuentra nada que cambiar |
| A3: la cancelación llega antes | 4b |
| A4: pasada su retención | 4 no hace nada |
| E1, E2: credencial, uuid | 1 rechazado |
| E3: no es de quien llama | 3 responde `404` |
| E4: orden ilegible | 1b se confirma |

## Notas

El estado solo cambia si el estado leído sigue siendo el actual, en una sola sentencia, así que una cancelación y el final de una ventana nunca ganan las dos. Solo se cancela una solicitud en la que todavía se está trabajando; una que ya terminó (completada, rechazada, fallida, cancelada) se deja como está, con su resultado, y no se publica nada.
