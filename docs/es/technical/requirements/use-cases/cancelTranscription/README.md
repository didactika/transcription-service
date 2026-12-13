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
| Objetivo | Detener una solicitud y borrar lo que produjo. |
| Tipo | Principal, esencial |
| Nivel | Objetivo de usuario |
| Requisito | RF-008 |
| Entidades del dominio | Request, Window, Transcript, Job |

## Contexto

Un solicitante ya no necesita un texto, o un servicio retira su orden. La cancelación detiene el trabajo que no ha empezado y borra lo que dejó la solicitud, incluido un resultado ya guardado.

## Precondiciones

- Por HTTP, el solicitante tiene `transcriptions:write` y puede ver la solicitud.
- Por el bus, la orden `cancel_transcription` lleva `request.uuid`.

## Postcondiciones

- Éxito: La solicitud está `canceled`, sus ventanas y su resultado se borran, se encola la liberación de su audio y se publica `transcription_canceled`.
- Fallo: Una solicitud ya cancelada se queda como está.

## Flujo principal

| Paso | Actor | Sistema |
| --- | --- | --- |
| 1 | Envía `DELETE /v1/transcriptions/{uuid}` o la orden `cancel_transcription`. | Pasa la solicitud a `canceled` si no lo estaba, con su historial. |
| 2 |  | Borra las ventanas y el resultado, olvida la dirección y encola la liberación del audio, en la misma transacción. |
| 3 | Recibe `202` con la solicitud, o el evento `transcription_canceled`. | Los trabajos que aún quedaban en la cola encuentran la solicitud cancelada y no hacen nada. |

## Flujos alternativos

| ID | Empieza en el paso | Condición | Comportamiento | Termina |
| --- | --- | --- | --- | --- |
| A1 | 1 | La solicitud ya está cancelada. | Responde con la solicitud tal como está. | Fin |
| A2 | 1 | `cancel_transcription` llega antes que su `transcribe_media`. | Guarda la solicitud como cancelada; la orden, cuando llega, no crea trabajo. | Fin |

## Reglas de negocio

| ID | Regla |
| --- | --- |
| RN-009 | Una cancelación que llega antes que su solicitud deja la solicitud cancelada, y la solicitud no crea trabajo al llegar. |
| RN-014 | Cancelar una solicitud completada borra su resultado. |

## Especificación

Fuente de verdad del comportamiento: [specification.puml](./specification.puml)

![Especificación](./specification.svg)
