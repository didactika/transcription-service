---
id: UC-002
name: orderTranscription
title: Pedir una transcripción por el bus
actor: Ordering service
package: Messaging
status: draft
origin: code
sourceOfTruth: code
requirement: RF-006, RF-007
includes: transcribeMedium
extends: 
---

# UC-002 Pedir una transcripción por el bus

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | **Requisitos** | [Análisis](../../../analysis/use-cases/orderTranscription/README.md) | [Diseño](../../../design/use-cases/orderTranscription/README.md) | [Implementación](../../../implementation/use-cases/orderTranscription/README.md) | [Pruebas](../../../implementation/use-cases/orderTranscription/README.md#pruebas) |

## Información del caso de uso

| Campo | Valor |
| --- | --- |
| Actor | Ordering service |
| Paquete | Messaging |
| Objetivo | Pedir una transcripción con un mensaje y recibir lo que ocurre como eventos. |
| Tipo | Principal, esencial |
| Nivel | Objetivo de usuario |
| Requisito | RF-006, RF-007 |
| Entidades del dominio | Request, Message, Transcript |

## Contexto

Otro servicio trabaja con el bus de mensajes, no por HTTP. Envía la orden `transcribe_media` y espera los eventos. El resultado viaja en el evento `transcription_completed`, cortado en partes ordenadas cuando no cabe en un mensaje.

## Precondiciones

- El servicio ejecuta el `subscriber` y el `publisher`, con `EVENTS_ENABLED=true`.
- La orden lleva `uuid`, `fired_at` y `request.uuid`.
- Si el servicio comprueba firmas o exige cifrado, la orden va firmada por una clave de confianza y `media.url` llega sellado.

## Postcondiciones

- Éxito: La solicitud se guarda una sola vez y cada cambio suyo se anuncia con un evento guardado junto al cambio.
- Fallo: Una orden que no se puede leer se confirma y se registra, nunca se reintenta; una dirección que no se puede leer rechaza la solicitud con `transcription_failed`; una orden que no puede aplicarse tras `WORKER_MAX_ATTEMPTS` hace fallar su solicitud con `retries_exhausted`.

## Flujo principal

| Paso | Actor | Sistema |
| --- | --- | --- |
| 1 | Publica `transcribe_media` con la solicitud, el medio y las opciones. | Anota la orden en la bandeja de entrada, para que una entrega repetida no haga nada. |
| 2 |  | Comprueba la firma y abre un `media.url` sellado, según digan `EVENT_SIGNATURE_CHECK` y `EVENT_ENCRYPTION_CHECK`. |
| 3 |  | El `worker` aplica las órdenes inscritas por lotes, tipo a tipo dentro de puntos de guardado: guarda la solicitud y encola su planificación, como en [Pedir una transcripción](../requestTranscription/README.md). |
| 4 |  | Sigue con [Transcribir un medio](../transcribeMedium/README.md); cada cambio guarda su evento en la bandeja de salida en la misma transacción. |
| 5 | Recibe `transcription_started`, `language_detected` y `transcription_completed` en una o varias partes. | El `publisher` envía los eventos guardados con su clave de enrutado, firmados si hay clave de firma. |

## Flujos alternativos

| ID | Empieza en el paso | Condición | Comportamiento | Termina |
| --- | --- | --- | --- | --- |
| A1 | 1 | La orden no sigue su esquema, su firma falta o es mala, o ya se había recibido. | La confirma y registra el motivo; nada cambia. | Fin |
| A2 | 3 | La dirección no se puede leer. | Guarda la solicitud como rechazada y publica `transcription_failed` con `side: requester`. | Fin |
| A3 | 4 | La transcripción se rechaza, falla o se cancela. | Publica `transcription_failed` o `transcription_canceled`. | Fin |
| A4 | 3 | El `request.uuid` perteneció a una solicitud pasada su retención. | No crea nada. | Fin |
| A5 | 3 | Aplicar la orden falla. | Aplica las demás de su lote y la reintenta por separado; si agota sus intentos, hace fallar su solicitud con `retries_exhausted` y emite `notification_generated`. | Paso 3 o Fin |

## Reglas de negocio

| ID | Regla |
| --- | --- |
| RN-001 | Un `request.uuid` repetido no crea trabajo nuevo, tampoco mientras se conserva la lápida de su solicitud. |
| RN-010 | Cada evento nombra su solicitud por `uuid` y `reference` y nada más; un resultado demasiado grande para `EVENT_MAX_BYTES` viaja en partes ordenadas, cada una con la huella del total. |
| RN-011 | Un evento se publica si y solo si su cambio se guardó. |
| RN-013 | Con la comprobación de firmas activa, se rechaza una orden sin firma, alterada o ajena; si se exige cifrado, se rechaza `media.url` en claro. |

## Especificación

Fuente de verdad del comportamiento: [specification.puml](./specification.puml)

![Especificación](./specification.svg)
