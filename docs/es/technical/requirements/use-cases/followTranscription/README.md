---
id: UC-004
name: followTranscription
title: Seguir las transcripciones
actor: Requester
package: Requests
status: draft
origin: code
sourceOfTruth: code
requirement: RF-004
includes: 
extends: 
---

# UC-004 Seguir las transcripciones

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | **Requisitos** | [Análisis](../../../analysis/use-cases/followTranscription/README.md) | [Diseño](../../../design/use-cases/followTranscription/README.md) | [Implementación](../../../implementation/use-cases/followTranscription/README.md) | [Pruebas](../../../implementation/use-cases/followTranscription/README.md#pruebas) |

## Información del caso de uso

| Campo | Valor |
| --- | --- |
| Actor | Requester |
| Paquete | Requests |
| Objetivo | Saber en qué punto está una solicitud y encontrar las propias. |
| Tipo | Principal, esencial |
| Nivel | Objetivo de usuario |
| Requisito | RF-004 |
| Entidades del dominio | Request |

## Contexto

Un solicitante que no escucha el bus lee el estado de una solicitud, su historial y sus idiomas, o lista sus solicitudes para encontrar una por su `reference`.

## Precondiciones

- El solicitante tiene el permiso `transcriptions:read`.

## Postcondiciones

- Éxito: El solicitante ve la solicitud o la página de solicitudes que pidió.
- Fallo: Una solicitud de otro solicitante responde `404`, como si no existiera.

## Flujo principal

| Paso | Actor | Sistema |
| --- | --- | --- |
| 1 | Envía `GET /v1/transcriptions/{uuid}`. | Busca la solicitud entre las que el solicitante puede ver. |
| 2 |  | Responde con el estado, su paso y lo que espera, el historial, los idiomas, el avance de las ventanas y el fallo, si lo hay, con su lado. |
| 3 | Envía `GET /v1/transcriptions` con `status`, `reference`, `page` o `cursor`. | Responde con las solicitudes más nuevas primero, una página en HAL con sus enlaces, y el cursor de la siguiente cuando se lee por cursor. |

## Flujos alternativos

| ID | Empieza en el paso | Condición | Comportamiento | Termina |
| --- | --- | --- | --- | --- |
| A1 | 1 | La solicitud no existe o es de otro solicitante. | Responde `404`. | Fin |
| A2 | 3 | El cursor no lo escribió el servicio. | Responde `400`. | Fin |

## Reglas de negocio

| ID | Regla |
| --- | --- |
| RN-007 | Un solicitante solo ve sus propias solicitudes, salvo que tenga `transcriptions:read_all`. Cualquier otra responde `404`. |

## Especificación

Fuente de verdad del comportamiento: [specification.puml](./specification.puml)

![Especificación](./specification.svg)
