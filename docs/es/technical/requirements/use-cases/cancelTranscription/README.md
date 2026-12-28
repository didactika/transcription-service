---
id: UC-006
name: cancelTranscription
title: Cancelar una transcripción
actor: Requester, OrderingService
package: Requests
status: draft
origin: code
sourceOfTruth: code
entryPoints: DELETE /v1/transcriptions/:uuid, {namespace}.cancel_transcription
requirement: RF-008, RF-006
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
| Actor | Solicitante, Servicio que ordena |
| Actores secundarios | Ninguno: al motor solo se le avisa mediante la liberación del medio. |
| Paquete | Solicitudes |
| Objetivo | Detener una solicitud en la que todavía se está trabajando. |
| Tipo | Principal, esencial |
| Nivel | Objetivo de usuario |
| Disparador | `DELETE /v1/transcriptions/{uuid}`, o la orden `<EVENT_NAMESPACE>.cancel_transcription` |
| Requisito | RF-008, RF-006 |
| Entidades del dominio | Solicitud, Ventana, Trabajo, Medio, Mensaje |

## Contexto

Un solicitante ya no necesita un texto, o un servicio que ordena retira su orden. La cancelación detiene el trabajo de una solicitud en la que todavía se está trabajando y olvida lo que dejó. Una solicitud que ya terminó conserva su estado y su resultado: quien quiera otro lo vuelve a pedir. En el bus, una cancelación puede llegar incluso antes que su orden, y entonces la orden no crea trabajo.

## Interesados e intereses

| Interesado | Interés |
| --- | --- |
| Solicitante, Servicio que ordena | El trabajo se detiene en el momento y no cuesta nada más; un resultado ya hecho nunca se pierde por una cancelación tardía; un evento dice que se canceló. |
| Otros solicitantes | Nadie más puede cancelar sus solicitudes, ni siquiera con `transcriptions:read_all`. |
| Operador | Una solicitud cancelada no deja atrás ningún trabajo, llamada al motor ni audio en caché. |

## Precondiciones

- Por HTTP, el solicitante tiene `transcriptions:write` y es quien pidió la solicitud.
- Por el bus, la orden `cancel_transcription` lleva `uuid`, `fired_at` y `request.uuid`, y pasa las comprobaciones de [Pedir una transcripción por el bus](../orderTranscription/README.md) (pasos 1 a 5).

## Postcondiciones

- Éxito: La solicitud está `canceled`, con el paso `canceled` en su historial; sus trabajos no empezados se omiten (`request_canceled`), se olvidan sus ventanas y la dirección de su medio, sus llamadas al motor todavía abiertas se cierran como `failed`, se encola la liberación de su audio y se publica `transcription_canceled`, todo en una sola transacción.
- Fallo: Una solicitud que ya terminó (completada, rechazada, fallida o cancelada) se queda como está, con su resultado, y no se publica nada.
- Garantía mínima: una cancelación y el final del trabajo nunca ganan los dos; un trabajo que se ejecuta mientras se cancela la solicitud no cambia nada.

## Flujo principal

| Paso | Actor | Sistema |
| --- | --- | --- |
| 1 | Envía `DELETE /v1/transcriptions/{uuid}`. | Identifica la credencial y comprueba `transcriptions:write` y que `uuid` es un uuid. |
| 2 |  | Busca la solicitud y comprueba que la pidió quien llama. |
| 3 |  | Pasa la solicitud a `canceled` solo si todavía se está trabajando en ella, en una sentencia que escribe el paso en su historial y olvida su dirección. |
| 4 |  | En la misma transacción cierra las llamadas de la solicitud todavía abiertas, borra sus ventanas, omite su plan, sus ventanas y su montaje en cola, encola `MEDIA_RELEASE` para su medio y guarda `transcription_canceled`. |
| 5 |  | Anota `cancel_transcription` en el registro de auditoría. |
| 6 | Recibe `202` con la solicitud. | Un trabajo de la solicitud que está en marcha la encuentra cancelada al guardar, no cambia nada y se omite; un medio que preparó mientras tanto se libera. |

## Flujos alternativos

| ID | Empieza en el paso | Condición | Comportamiento | Termina |
| --- | --- | --- | --- | --- |
| A1 | 1 | El servicio que ordena publica `cancel_transcription`. | El worker la aplica con las demás cancelaciones de su lote, antes que los medios y las solicitudes nuevas de ese lote, y ejecuta los pasos 3 y 4 para cada una; no se responde nada salvo el evento. | Paso 6 |
| A2 | 3 | La solicitud ya terminó: completada, rechazada, fallida o cancelada. | La deja como está, con su resultado, y no publica nada; por HTTP responde `202` con la solicitud tal como está. | Fin |
| A3 | A1 | `cancel_transcription` llega antes que su `transcribe_media`. | Guarda la solicitud como `canceled` (`canceled_before_arrival`) y publica `transcription_canceled`; la orden, cuando llega, encuentra el `request.uuid` conocido y no crea trabajo. | Fin |
| A4 | A1 | `cancel_transcription` nombra una solicitud pasada su retención. | No hace nada. | Fin |
| A5 | 1 | La misma solicitud se cancela varias veces a la vez. | Gana una cancelación; las demás la encuentran terminada y no cambian nada. | Fin |

## Flujos de excepción

| ID | Empieza en el paso | Condición | Comportamiento | Termina |
| --- | --- | --- | --- | --- |
| E1 | 1 | Sin credencial válida, sin `transcriptions:write`, o superado el límite de peticiones. | Responde `401`, `403` o `429`. | Fin |
| E2 | 1 | `uuid` no es un uuid. | Responde `400`. | Fin |
| E3 | 2 | La solicitud no existe, o es de otro solicitante, también cuando quien llama tiene `transcriptions:read_all`. | Responde `404 not_found` y no cambia nada. | Fin |
| E4 | A1 | La orden no sigue su esquema o su firma no es válida. | Se confirma y se registra; no cambia nada ([Pedir una transcripción por el bus](../orderTranscription/README.md), E1 y E2). | Fin |

## Reglas de negocio

| ID | Regla |
| --- | --- |
| RN-009 | Una cancelación que llega antes que su solicitud deja la solicitud cancelada, con `transcription_canceled`, y la solicitud no crea trabajo al llegar; una de una solicitud pasada su retención no hace nada. |
| RN-014 | Una cancelación solo se aplica a una solicitud en la que todavía se está trabajando; una solicitud que terminó conserva su estado y su resultado, y no se publica nada. |
| RN-017 | Solo el registro de solicitudes cambia el estado, y solo desde el estado que leyó. |

## Requisitos especiales

| ID | Cómo condiciona este caso de uso |
| --- | --- |
| RNF-002 | El cambio de estado, el cierre del trabajo y el evento son una sola transacción. |
| RNF-005 | Por HTTP la ruta necesita `transcriptions:write` y que la solicitud sea de quien llama. |
| RNF-007 | La dirección del medio se olvida y su audio se libera. |

## Puntos de extensión

Ninguno. Una cancelación puede llegar en cualquier paso de [Transcribir un medio](../transcribeMedium/README.md) mientras se trabaja en la solicitud; ese caso de uso la lista entre sus puntos de extensión.

## Escenarios

| ID | Camino | Resultado esperado | Cubierto por |
| --- | --- | --- | --- |
| S1 | Flujo principal | Solicitud cancelada, lo que queda borrado, ventanas no empezadas omitidas | `tests/integration/transcriptions.spec.ts:542` |
| S2 | A2 | Una solicitud completada se conserva con su resultado y sin `transcription_canceled` | `tests/integration/transcriptions.spec.ts:566` |
| S3 | A2, cancelada otra vez | Sin resultado, y sigue cancelada cuando se vuelve a pedir que se cancele | `tests/integration/api-edges.spec.ts:132` |
| S4 | A1 y A3 | Cancelada llegue primero la orden que llegue | `tests/integration/orders.spec.ts:124` |
| S5 | A1 en un lote | Las cancelaciones se aplican primero en la pasada del worker | `tests/integration/transcriptions.spec.ts:251` |
| S6 | A4 | Una lápida impide que un `request.uuid` vuelva a transcribirse | `tests/integration/request-lifecycle.spec.ts:154` |
| S7 | A5 | Cancelada una sola vez cuando se cancela varias veces a la vez | `tests/integration/api-edges.spec.ts:109` |
| S8 | E3 | `transcriptions:read_all` nunca cancela las solicitudes de otros | `tests/integration/api-edges.spec.ts:117` |
| S9 | Paso 6 | Se libera un medio preparado o vuelto a leer para una solicitud cancelada mientras tanto | `tests/integration/request-lifecycle.spec.ts:91`, `tests/integration/request-lifecycle.spec.ts:107` |

## Especificación

Fuente de verdad del comportamiento: [specification.puml](./specification.puml)

![Especificación](./specification.svg)
