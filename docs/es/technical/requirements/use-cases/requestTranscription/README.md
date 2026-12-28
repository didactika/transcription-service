---
id: UC-001
name: requestTranscription
title: Pedir una transcripción
actor: Requester
package: Requests
status: draft
origin: code
sourceOfTruth: code
entryPoints: POST /v1/transcriptions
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
| Actor | Solicitante |
| Actores secundarios | El motor de voz, solo para comprobar opciones distintas de las predeterminadas; aquí no se abre el medio: el motor lo lee más tarde, en [Transcribir un medio](../transcribeMedium/README.md). |
| Paquete | Solicitudes |
| Objetivo | Convertir en texto el habla de un medio situado en una dirección HTTPS. |
| Tipo | Principal, esencial |
| Nivel | Objetivo de usuario |
| Disparador | `POST /v1/transcriptions` |
| Requisito | RF-001 |
| Entidades del dominio | Solicitud, Medio, Trabajo, Credencial |

## Contexto

Una aplicación tiene un archivo de audio o vídeo en una dirección y necesita su texto, con tiempos. Lo pide una vez y vuelve a por el resultado, o sigue los eventos. Nunca envía el archivo: el servicio lee solo el audio, desde la dirección. Pedir es idempotente, así que un cliente que no está seguro de que su solicitud llegó puede volver a enviarla con el mismo `request.uuid`.

## Interesados e intereses

| Interesado | Interés |
| --- | --- |
| Solicitante | Una sola solicitud por `request.uuid`, la envíe las veces que la envíe; enterarse en el momento, sin que se guarde nada, cuando se rechaza la dirección o el cuerpo. |
| Otros solicitantes | Su `request.uuid` nunca se puede ocupar ni leer por esta ruta. |
| Operador | Una dirección no válida no cuesta ningún trabajo ni ninguna llamada al motor; cada solicitud creada deja una entrada de auditoría sin contenido ni credenciales. |
| Servidor del medio | Nunca se le pide una dirección que el servicio no deba leer. |

## Precondiciones

- El solicitante tiene una clave de servicio o un token con el permiso `transcriptions:write`.
- El solicitante y su dirección están dentro de los límites de peticiones.

## Postcondiciones

- Éxito: Existe una solicitud en `queued`, esperando `pipeline`, con el paso `queued` en su historial, y su trabajo `TRANSCRIPTION_PLAN` está en la cola; el registro de auditoría tiene `request_transcription`. O se devuelve sin cambios la solicitud que el mismo solicitante ya guardó con el mismo `request.uuid`.
- Fallo: No se guarda nada; la respuesta es un documento de problema con su estado y su código.
- Garantía mínima: nunca hay más de una solicitud para un mismo `request.uuid`, tampoco cuando se envía varias veces a la vez.

## Flujo principal

| Paso | Actor | Sistema |
| --- | --- | --- |
| 1 | Envía `POST /v1/transcriptions` con `media.url` y, si quiere, `request.uuid`, `reference`, `priority`, `media.content_type`, `media.duration_seconds`, `options.languages`, `options.word_timestamps`, `options.segmentation`, `options.transcript_mode` y `options.region_max_seconds`. | Comprueba el límite de peticiones de la dirección, identifica la credencial y comprueba el permiso `transcriptions:write` y el límite de peticiones de la identidad. |
| 2 |  | Valida el cuerpo con su esquema, rechazando los campos desconocidos, y rellena los valores por defecto: `priority` `normal`, sin idiomas, sin palabras, la segmentación del servicio, una transcripción `verbatim`; los códigos de idioma se pasan a minúsculas. Si `transcript_mode` no es `verbatim` o se indica `region_max_seconds`, pregunta al motor si los modelos de los idiomas los admiten (RN-023). |
| 3 |  | Comprueba la dirección: HTTPS, sin usuario ni contraseña, un host de `MEDIA_ALLOWED_HOSTS` cuando la lista está definida, fuera de redes privadas. |
| 4 |  | Toma el `request.uuid` recibido, o uno nuevo, y no encuentra ninguna solicitud ni ninguna lápida con él. |
| 5 |  | En una sola transacción guarda la solicitud en `queued`, esperando `pipeline`, y encola `TRANSCRIPTION_PLAN` por delante de las órdenes del bus, según su prioridad. |
| 6 |  | Anota `request_transcription` en el registro de auditoría. |
| 7 | Recibe `201` con la solicitud. |  |
| 8 |  | El trabajo sigue en [Transcribir un medio](../transcribeMedium/README.md). |

## Flujos alternativos

| ID | Empieza en el paso | Condición | Comportamiento | Termina |
| --- | --- | --- | --- | --- |
| A1 | 4 | El mismo solicitante ya envió este `request.uuid`. | Responde `200` con la solicitud guardada tal como está; no crea trabajo ni anota nada. | Fin |
| A2 | 5 | El mismo solicitante envía el mismo `request.uuid` varias veces a la vez. | Exactamente una llamada la guarda y responde `201`; las demás la encuentran y responden `200`. | Fin |
| A3 | 2 | El motor no responde a la comprobación de las opciones. | Acepta la solicitud y lo anota en el registro; el motor vuelve a comprobar las opciones antes de leer el medio ([Transcribir un medio](../transcribeMedium/README.md), E7). | Paso 3 |

## Flujos de excepción

| ID | Empieza en el paso | Condición | Comportamiento | Termina |
| --- | --- | --- | --- | --- |
| E1 | 1 | No hay credencial, o la que hay no es válida, caducó o se quitó. | Responde `401 unauthorized` y cuenta una autenticación fallida de la dirección. | Fin |
| E2 | 1 | La credencial no tiene `transcriptions:write`. | Responde `403 insufficient_scope`. | Fin |
| E3 | 1 | La dirección superó sus autenticaciones fallidas, o la identidad sus peticiones. | Responde `429 rate_limited`, antes de comprobar ninguna credencial cuando se trata de la dirección. | Fin |
| E4 | 2 | El cuerpo no es JSON o es demasiado grande. | Responde `415 unsupported_media_type` o `413 payload_too_large`. | Fin |
| E5 | 2 | El cuerpo no sigue el esquema: un campo desconocido, un código que no es un idioma, texto con un carácter NUL o UTF-16 roto, un valor fuera de sus límites. | Responde `400 invalid_request` con el primer problema; no se guarda nada. | Fin |
| E6 | 3 | La dirección no se puede leer. | Responde `422 media_host_not_allowed`; no se guarda nada. | Fin |
| E7 | 4 | Otro solicitante usó este `request.uuid`, también cuando quien llama tiene `transcriptions:read_all`. | Responde `409 request_uuid_taken`. | Fin |
| E8 | 4 | Este `request.uuid` perteneció a una solicitud pasada su retención. | Responde `409 request_uuid_expired`; no se guarda nada. | Fin |
| E9 | 2 | El modelo del motor no admite las opciones: `clean` en un modelo que solo escribe `verbatim`, o un `region_max_seconds` fuera de su clip. | Responde `422 option_unsupported` con `allowed`, lo que puede enviarse en su lugar; no se guarda nada. | Fin |

## Reglas de negocio

| ID | Regla |
| --- | --- |
| RN-001 | Un `request.uuid` repetido no crea trabajo nuevo, tampoco mientras se conserva la lápida de su solicitud; uno usado por otro solicitante se rechaza. |
| RN-002 | Solo se leen direcciones HTTPS sin credenciales, de un host permitido y fuera de redes privadas. |
| RN-023 | Una opción nunca se ignora: lo que un modelo de la solicitud no admite se rechaza con `option_unsupported`; solo la respuesta `422` de la API indica qué puede enviarse en su lugar (`allowed`). |
| RN-019 | La solicitud espera su turno en la tubería; las solicitudes de la API van por delante de las órdenes del bus. |

## Requisitos especiales

| ID | Cómo condiciona este caso de uso |
| --- | --- |
| RNF-005 | La ruta necesita `transcriptions:write`; las peticiones se cuentan por identidad y las autenticaciones fallidas por dirección. |
| RNF-004 | La dirección se comprueba antes de guardar nada, y otra vez en el motor cuando la lee. |
| RNF-007 | La entrada de auditoría guarda quién, qué y el `uuid`, nunca la dirección ni la credencial. |
| RNF-009 | El cuerpo, las respuestas y los problemas siguen `docs/api/openapi.yaml`. |

## Puntos de extensión

| Punto | Caso de uso |
| --- | --- |
| Después del paso 7 | Incluye [Transcribir un medio](../transcribeMedium/README.md) (UC-003). |

## Escenarios

| ID | Camino | Resultado esperado | Cubierto por |
| --- | --- | --- | --- |
| S1 | Flujo principal | `201`, solicitud `queued`, un plan en cola, y después completada por UC-003 | `tests/integration/transcriptions.spec.ts:62` |
| S2 | A1 y E7 | `201`, `200`, `409 request_uuid_taken`; un solo plan | `tests/integration/transcriptions.spec.ts:581` |
| S3 | A2 | Un `201`, los demás `200` o `409` | `tests/integration/api-edges.spec.ts:94` |
| S4 | E8 | `409 request_uuid_expired` para una lápida | `tests/integration/request-lifecycle.spec.ts:154` |
| S5 | E5 y E6 | `422 media_host_not_allowed` para otro host y para HTTP; `400` para un campo desconocido y un idioma no válido; no se guarda nada | `tests/integration/transcriptions.spec.ts:594` |
| S6 | E4 | `413` y `415` como problemas | `tests/integration/api-edges.spec.ts:79` |
| S7 | E1 y E3 | Identidades contadas por separado; una dirección rechazada antes de comprobar ninguna credencial | `tests/integration/rate-limits.spec.ts:36`, `tests/integration/rate-limits.spec.ts:41` |
| S8 | E7 con `transcriptions:read_all` | `409` en lugar de la solicitud de otro solicitante | `tests/integration/api-edges.spec.ts:117` |
| S9 | Paso 2 | Valores por defecto rellenados, códigos de idioma en minúsculas | `tests/unit/requests.spec.ts:45`, `tests/unit/requests.spec.ts:53` |
| S10 | Paso 2 | Estilo y tramo más largo aceptados; `verbatim` por defecto; valores no válidos rechazados con `400` sin preguntar al motor | `tests/unit/requests.spec.ts:155`, `tests/integration/transcript-options.spec.ts:119` |
| S11 | Paso 2, opciones admitidas | Comprobadas con el motor, guardadas y mostradas en la solicitud | `tests/integration/transcript-options.spec.ts:61` |
| S12 | E9 | `422 option_unsupported` con `allowed` para un tramo más largo que el clip y para `clean` en un modelo sin él; nada guardado | `tests/integration/transcript-options.spec.ts:97`, `tests/integration/transcript-options.spec.ts:106` |
| S13 | A3 | Aceptada sin comprobar; el motor la rechaza antes de leer el medio | `tests/integration/transcript-options.spec.ts:125` |

## Especificación

Fuente de verdad del comportamiento: [specification.puml](./specification.puml)

![Especificación](./specification.svg)
