---
id: UC-005
name: readResult
title: Leer un resultado
actor: Requester
package: Requests
status: draft
origin: code
sourceOfTruth: code
requirement: RF-005
includes: 
extends: 
---

# UC-005 Leer un resultado

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | **Requisitos** | [Análisis](../../../analysis/use-cases/readResult/README.md) | [Diseño](../../../design/use-cases/readResult/README.md) | [Implementación](../../../implementation/use-cases/readResult/README.md) | [Pruebas](../../../implementation/use-cases/readResult/README.md#pruebas) |

## Información del caso de uso

| Campo | Valor |
| --- | --- |
| Actor | Requester |
| Paquete | Requests |
| Objetivo | Obtener el texto de una solicitud completada en el formato que se necesite. |
| Tipo | Principal, esencial |
| Nivel | Objetivo de usuario |
| Requisito | RF-005 |
| Entidades del dominio | Transcript, Segment |

## Contexto

Cuando una solicitud está completada, su resultado se puede leer como JSON con segmentos y, si se pide, palabras; como subtítulos WebVTT o SubRip; o como texto plano.

## Precondiciones

- El solicitante tiene el permiso `transcriptions:read` y puede ver la solicitud.
- La solicitud está `completed`.

## Postcondiciones

- Éxito: El solicitante tiene el resultado en el formato pedido.
- Fallo: La respuesta dice que el resultado aún no está listo o que ya no se conserva.

## Flujo principal

| Paso | Actor | Sistema |
| --- | --- | --- |
| 1 | Envía `GET /v1/transcriptions/{uuid}/result` con `format` y `words`. | Comprueba que la solicitud es visible y está completada. |
| 2 |  | Lee el resultado y lo escribe en el formato pedido; WebVTT marca los segmentos que están en otro idioma. |
| 3 | Recibe el resultado con su tipo de contenido. |  |

## Flujos alternativos

| ID | Empieza en el paso | Condición | Comportamiento | Termina |
| --- | --- | --- | --- | --- |
| A1 | 1 | La solicitud no está completada. | Responde `409 result_not_ready`. | Fin |
| A2 | 1 | El resultado superó `RESULT_RETENTION_HOURS`. | Responde `410 result_expired`. | Fin |

## Reglas de negocio

| ID | Regla |
| --- | --- |
| RN-008 | Un resultado existe desde que se completa hasta `RESULT_RETENTION_HOURS` después. |

## Especificación

Fuente de verdad del comportamiento: [specification.puml](./specification.puml)

![Especificación](./specification.svg)
