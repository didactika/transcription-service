---
id: UC-006
name: cancelTranscription
title: Cancelar una transcripción
actor: Requester, Ordering service
package: Requests
status: draft
origin: code
sourceOfTruth: code
requirement: RF-008
includes: 
extends: 
---

# UC-006 Cancelar una transcripción

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | **Requisitos** | [Análisis](../../../analysis/use-cases/cancelTranscription/README.md) | [Diseño](../../../design/use-cases/cancelTranscription/README.md) | [Implementación](../../../implementation/use-cases/cancelTranscription/README.md) | [Pruebas](../../../implementation/use-cases/cancelTranscription/README.md#pruebas) |

## Información del caso de uso

| Campo | Valor |
| --- | --- |
| Actor | Requester, Ordering service |
| Paquete | Requests |
| Objetivo | Detener una solicitud en la que todavía se está trabajando. |
| Tipo | Principal, esencial |
| Nivel | Objetivo de usuario |
| Requisito | RF-008 |
| Entidades del dominio | Request, Window, Job |

## Contexto

Un solicitante ya no necesita un texto, o un servicio retira su orden. La cancelación detiene el trabajo de una solicitud en la que todavía se está trabajando y olvida lo que dejó. Una solicitud que ya terminó conserva su estado y su resultado.

## Precondiciones

- Por HTTP, el solicitante tiene `transcriptions:write` y es quien pidió la solicitud.
- Por el bus, la orden `cancel_transcription` lleva `request.uuid`.

## Postcondiciones

- Éxito: La solicitud está `canceled`; sus trabajos no empezados se omiten, se olvidan sus ventanas y la dirección de su medio, se cierran sus llamadas al motor, se encola la liberación de su audio y se publica `transcription_canceled`.
- Fallo: Una solicitud que ya terminó (completada, rechazada, fallida o cancelada) se queda como está, con su resultado, y no se publica nada.

## Flujo principal

| Paso | Actor | Sistema |
| --- | --- | --- |
| 1 | Envía `DELETE /v1/transcriptions/{uuid}` o la orden `cancel_transcription`. | Pasa la solicitud a `canceled` si todavía se está trabajando en ella, con su historial. |
| 2 |  | Omite sus trabajos en cola, olvida las ventanas y la dirección, cierra sus llamadas al motor y encola la liberación del audio, en la misma transacción. |
| 3 | Recibe `202` con la solicitud, o el evento `transcription_canceled`. | Un trabajo de la solicitud que está en marcha la encuentra cancelada al guardar, y lo que ha hecho se descarta. |

## Flujos alternativos

| ID | Empieza en el paso | Condición | Comportamiento | Termina |
| --- | --- | --- | --- | --- |
| A1 | 1 | La solicitud ya terminó: completada, rechazada, fallida o cancelada. | Responde `202` con la solicitud tal como está, conserva su resultado y no publica nada. | Fin |
| A2 | 1 | `cancel_transcription` llega antes que su `transcribe_media`. | Guarda la solicitud como cancelada (`canceled_before_arrival`); la orden, cuando llega, no crea trabajo. | Fin |
| A3 | 1 | `cancel_transcription` nombra una solicitud pasada su retención. | No hace nada. | Fin |
| A4 | 1 | Por HTTP, la solicitud pertenece a otro solicitante, también cuando quien llama tiene `transcriptions:read_all`. | Responde `404` y no cambia nada. | Fin |

## Reglas de negocio

| ID | Regla |
| --- | --- |
| RN-009 | Una cancelación que llega antes que su solicitud deja la solicitud cancelada, y la solicitud no crea trabajo al llegar. |
| RN-014 | Una cancelación solo se aplica a una solicitud en la que todavía se está trabajando; una solicitud que terminó conserva su estado y su resultado, y no se publica nada. |

## Especificación

Fuente de verdad del comportamiento: [specification.puml](./specification.puml)

![Especificación](./specification.svg)
