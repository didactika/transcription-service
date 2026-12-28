---
id: UC-004
name: followTranscription
title: Seguir las transcripciones
actor: Requester
package: Requests
status: draft
origin: code
sourceOfTruth: code
entryPoints: GET /v1/transcriptions, GET /v1/transcriptions/:uuid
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
| Actor | Solicitante |
| Actores secundarios | Ninguno. |
| Paquete | Solicitudes |
| Objetivo | Saber en qué punto está una solicitud y encontrar las propias. |
| Tipo | Principal, esencial |
| Nivel | Objetivo de usuario |
| Disparador | `GET /v1/transcriptions/{uuid}` o `GET /v1/transcriptions` |
| Requisito | RF-004 |
| Entidades del dominio | Solicitud |

## Contexto

Un solicitante que no escucha el bus lee el estado de una solicitud, lo que está haciendo o esperando, su historial y sus idiomas, o lista sus solicitudes para encontrar una por su `reference`. La lista se lee página a página, por número o por cursor; por cursor se cuenta una sola vez, así que una lista larga cuesta lo mismo en cada página.

## Interesados e intereses

| Interesado | Interés |
| --- | --- |
| Solicitante | Ver en cada paso qué hace su solicitud, qué espera y por qué terminó, y encontrar sus solicitudes por `reference`. |
| Otros solicitantes | Sus solicitudes siguen siendo invisibles: otra solicitud responde `404`, como si no existiera. |
| Operator, con `transcriptions:read_all` | Leer todas las solicitudes, para ayudar a un solicitante. |

## Precondiciones

- El solicitante tiene el permiso `transcriptions:read` y está dentro de los límites de peticiones.

## Postcondiciones

- Éxito: El solicitante ve la solicitud o la página de solicitudes que pidió. No cambia nada.
- Fallo: Una solicitud de otro solicitante responde `404`; una consulta que no es válida responde `400`.

## Flujo principal

| Paso | Actor | Sistema |
| --- | --- | --- |
| 1 | Envía `GET /v1/transcriptions/{uuid}`. | Identifica la credencial y comprueba `transcriptions:read` y que `uuid` es un uuid. |
| 2 |  | Busca la solicitud entre las que el solicitante puede ver. |
| 3 | Recibe `200` con la solicitud. | Responde con el estado, `stage`, `waiting_for`, el host y las peticiones del medio (`media.requests`, `media.attempt`), las opciones, los idiomas, las ventanas (`total`, `done`, `running`), el historial con sus motivos, los tiempos y el fallo con su `side`, si lo hay. |
| 4 | Envía `GET /v1/transcriptions` con `status`, `reference`, `limit` y `page`. | Valida la consulta y responde con las solicitudes más nuevas primero, una página en HAL con `data`, `pagination` y `_links`. |
| 5 | Envía la misma consulta con `cursor` igual al `nextCursor` de una página. | Lee la página siguiente a partir de la posición del cursor, sin volver a contar la lista, y la responde con el cursor siguiente mientras haya más. |

## Flujos alternativos

| ID | Empieza en el paso | Condición | Comportamiento | Termina |
| --- | --- | --- | --- | --- |
| A1 | 2 | El solicitante tiene `transcriptions:read_all`. | Encuentra la solicitud la haya pedido quien la haya pedido; la lista muestra todas las solicitudes. | Paso 3 |
| A2 | 4 | Sin página ni cursor. | Responde con la primera página, de `limit` solicitudes (50 por defecto, como mucho 200). | Paso 4 |

## Flujos de excepción

| ID | Empieza en el paso | Condición | Comportamiento | Termina |
| --- | --- | --- | --- | --- |
| E1 | 1, 4 | Sin credencial válida, o sin `transcriptions:read`. | Responde `401 unauthorized` o `403 insufficient_scope`. | Fin |
| E2 | 1, 4 | Se superó el límite de peticiones. | Responde `429 rate_limited`. | Fin |
| E3 | 1 | `uuid` no es un uuid. | Responde `400`. | Fin |
| E4 | 2 | La solicitud no existe o es de otro solicitante. | Responde `404 not_found`. | Fin |
| E5 | 4 | Un filtro desconocido, un estado que no existe, `page` o `limit` no escritos con dígitos decimales, `page` y `cursor` a la vez. | Responde `400 invalid_request`. | Fin |
| E6 | 5 | El cursor no lo escribió el servicio, o se alteró. | Responde `400 invalid_request`. | Fin |

## Reglas de negocio

| ID | Regla |
| --- | --- |
| RN-007 | Un solicitante solo ve sus propias solicitudes, salvo que tenga `transcriptions:read_all`. Cualquier otra responde `404`. |
| RN-017 | Solo el registro de solicitudes cambia el estado, con su paso en el historial, así que lo que se lee siempre es coherente. |
| RN-018 | `failure.side` distingue una solicitud rechazada (`requester`) de una fallida (`service`). |

## Requisitos especiales

| ID | Cómo condiciona este caso de uso |
| --- | --- |
| RNF-005 | Las rutas necesitan `transcriptions:read`; las peticiones se cuentan por identidad. |
| RNF-007 | La vista nunca muestra la dirección del medio, solo su host. |
| RNF-009 | Las respuestas siguen `docs/api/openapi.yaml`; las listas son páginas HAL. |

## Puntos de extensión

Ninguno.

## Escenarios

| ID | Camino | Resultado esperado | Cubierto por |
| --- | --- | --- | --- |
| S1 | Pasos 1 a 3 | `stage` y `waiting_for` en cada paso de una solicitud | `tests/integration/request-lifecycle.spec.ts:59` |
| S2 | Pasos 4 y 5, E4, E5 | Listas por estado y por referencia, página a página; cada solicitante solo las suyas; `page` y `cursor` a la vez rechazados | `tests/integration/transcriptions.spec.ts:607` |
| S3 | Paso 5 | Una lista recorrida por cursor se cuenta una sola vez, en su primera página | `tests/integration/request-lifecycle.spec.ts:272` |
| S4 | E6 | Cursores escritos y leídos; los ajenos se rechazan | `tests/unit/shared.spec.ts:58` |
| S5 | A1 | `transcriptions:read_all` lee las solicitudes de otros | `tests/integration/api-edges.spec.ts:117` |
| S6 | Pasos 4 y 5 | Páginas HAL por número y por cursor, con sus enlaces | `tests/unit/hal-pages.spec.ts:9`, `tests/unit/hal-pages.spec.ts:29` |
| S7 | Todos | Cada operación responde como describe el contrato | `tests/contract/openapi.spec.ts:51` |

## Especificación

Fuente de verdad del comportamiento: [specification.puml](./specification.puml)

![Especificación](./specification.svg)
