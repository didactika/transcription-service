---
id: UC-001
name: requestTranscription
title: Pedir una transcripción
actor: Requester
package: Requests
status: draft
origin: code
sourceOfTruth: code
requirement: RF-001
includes: transcribeMedium
extends: 
---

# UC-001 Pedir una transcripción

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | **Requisitos** | [Análisis](../../../analysis/use-cases/requestTranscription/README.md) | [Diseño](../../../design/use-cases/requestTranscription/README.md) | [Implementación](../../../implementation/use-cases/requestTranscription/README.md) | [Pruebas](../../../implementation/use-cases/requestTranscription/README.md#pruebas) |

## Información del caso de uso

| Campo | Valor |
| --- | --- |
| Actor | Requester |
| Paquete | Requests |
| Objetivo | Convertir en texto el habla de un medio situado en una dirección HTTPS. |
| Tipo | Principal, esencial |
| Nivel | Objetivo de usuario |
| Requisito | RF-001 |
| Entidades del dominio | Request, Medium, Job |

## Contexto

Una aplicación tiene un archivo de audio o vídeo en una dirección y necesita su texto, con tiempos. Lo pide una vez y vuelve a por el resultado, o sigue los eventos. Nunca envía el archivo: el servicio lee solo el audio, desde la dirección.

## Precondiciones

- El solicitante tiene una clave de servicio o un token con el permiso `transcriptions:write`.
- El medio está accesible en una dirección HTTPS de un host permitido.

## Postcondiciones

- Éxito: Existe una solicitud en estado `queued` con su trabajo de planificación en la cola, o se devuelve sin cambios la que ya estaba guardada con el mismo `request.uuid`.
- Fallo: No se guarda nada; la respuesta explica el motivo como documento de problema.

## Flujo principal

| Paso | Actor | Sistema |
| --- | --- | --- |
| 1 | Envía `POST /v1/transcriptions` con `media.url` y, si quiere, `request.uuid`, `reference`, `priority`, los idiomas esperados y la forma de los segmentos. | Comprueba el cuerpo con su esquema y rellena los valores por defecto. |
| 2 |  | Comprueba la dirección: HTTPS, sin credenciales, de un host permitido y fuera de redes privadas. |
| 3 |  | Guarda la solicitud en `queued` y encola `TRANSCRIPTION_PLAN` con la prioridad pedida, en una sola transacción. |
| 4 | Recibe `201` con la solicitud. | Sigue con [Transcribir un medio](../transcribeMedium/README.md). |

## Flujos alternativos

| ID | Empieza en el paso | Condición | Comportamiento | Termina |
| --- | --- | --- | --- | --- |
| A1 | 1 | El cuerpo no sigue el esquema o la dirección no se puede leer. | Responde `400` o `422 media_host_not_allowed`; no se guarda nada. | Fin |
| A2 | 3 | El mismo solicitante ya envió este `request.uuid`. | Responde `200` con la solicitud guardada y no crea trabajo nuevo. | Fin |
| A3 | 3 | Otro solicitante usó este `request.uuid`. | Responde `409 request_uuid_taken`. | Fin |
| A4 | 3 | Este `request.uuid` perteneció a una solicitud pasada su retención. | Responde `409 request_uuid_expired`; no se guarda nada. | Fin |

## Reglas de negocio

| ID | Regla |
| --- | --- |
| RN-001 | Un `request.uuid` repetido no crea trabajo nuevo, tampoco mientras se conserva la lápida de su solicitud. |
| RN-002 | Solo se leen direcciones HTTPS sin credenciales, de un host permitido y fuera de redes privadas. |

## Especificación

Fuente de verdad del comportamiento: [specification.puml](./specification.puml)

![Especificación](./specification.svg)
