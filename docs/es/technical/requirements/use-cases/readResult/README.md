---
id: UC-005
name: readResult
title: Leer un resultado
actor: Requester
package: Requests
status: draft
origin: code
sourceOfTruth: code
entryPoints: GET /v1/transcriptions/:uuid/result
requirement: RF-005, RF-013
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
| Actor | Solicitante |
| Actores secundarios | Ninguno. |
| Paquete | Solicitudes |
| Objetivo | Obtener el texto de una solicitud completada en el formato que se necesite, y saber qué tramos se dejaron fuera para revisar. |
| Tipo | Principal, esencial |
| Nivel | Objetivo de usuario |
| Disparador | `GET /v1/transcriptions/{uuid}/result` |
| Requisito | RF-005, RF-013 |
| Entidades del dominio | Transcripción, Segmento, Tramo de revisión |

## Contexto

Cuando una solicitud está completada, su resultado se puede leer como JSON con segmentos, los tramos dejados fuera para revisar y, si se pide, palabras; como subtítulos WebVTT o SubRip; o como texto plano. El JSON indica en `transcript.review` dónde entró en bucle el modelo de voz y se dejaron fuera sus palabras, para que alguien pueda revisar esos tramos; los subtítulos y el texto solo llevan los segmentos.

## Interesados e intereses

| Interesado | Interés |
| --- | --- |
| Solicitante | El resultado en el formato que necesita, la misma huella lo lea quien lo lea, y los tramos que revisar antes de publicar los subtítulos. |
| Persona que lee los subtítulos | Subtítulos que marcan las líneas que están en otro idioma. |
| Otros solicitantes | Sus resultados siguen siendo invisibles. |

## Precondiciones

- El solicitante tiene el permiso `transcriptions:read` y puede ver la solicitud.
- La solicitud está `completed` y su resultado está dentro de `RESULT_RETENTION_HOURS`.

## Postcondiciones

- Éxito: El solicitante tiene el resultado en el formato pedido. No cambia nada.
- Fallo: La respuesta dice que el resultado aún no está listo, que ya no se conserva o que no es visible.

## Flujo principal

| Paso | Actor | Sistema |
| --- | --- | --- |
| 1 | Envía `GET /v1/transcriptions/{uuid}/result` con `format` y `words`. | Identifica la credencial y comprueba `transcriptions:read`, que `uuid` es un uuid y la consulta. |
| 2 |  | Busca la solicitud entre las que el solicitante puede ver y comprueba que está `completed`. |
| 3 |  | Lee su transcripción. |
| 4 |  | Para `format=json`, escribe la solicitud, la transcripción (idioma, idiomas, duración, número de segmentos, huella y tamaño, `review`, los segmentos y, con `words=true`, las palabras) y las métricas (tiempo de cálculo, modelo de cada idioma) con `expires_at`. |
| 5 | Recibe `200` con el resultado y su tipo de contenido. |  |

## Flujos alternativos

| ID | Empieza en el paso | Condición | Comportamiento | Termina |
| --- | --- | --- | --- | --- |
| A1 | 4 | `format=vtt`. | Escribe WebVTT con el texto escapado; un segmento en un idioma distinto del principal lleva una marca de idioma. `text/vtt`. | Paso 5 |
| A2 | 4 | `format=srt` o `format=text`. | Escribe SubRip (`application/x-subrip`) o texto plano (`text/plain`). | Paso 5 |
| A3 | 4 | El motor dejó tramos fuera. | `transcript.review` lista cada uno con `start_ms`, `end_ms` y `reason: repetition`, por orden de tiempo; vacío cuando no hubo ninguno. Los subtítulos y el texto no lo llevan. | Paso 5 |
| A4 | 4 | `words=true` y la solicitud no pidió tiempos por palabra. | Responde `words` como una lista vacía. | Paso 5 |
| A5 | 2 | El solicitante tiene `transcriptions:read_all`. | Lee el resultado de cualquier solicitud. | Paso 3 |

## Flujos de excepción

| ID | Empieza en el paso | Condición | Comportamiento | Termina |
| --- | --- | --- | --- | --- |
| E1 | 1 | Sin credencial válida, sin `transcriptions:read`, o superado el límite de peticiones. | Responde `401`, `403` o `429`. | Fin |
| E2 | 1 | `uuid` no es un uuid, o la consulta tiene un parámetro o un valor desconocido. | Responde `400`. | Fin |
| E3 | 2 | La solicitud no existe o es de otro solicitante. | Responde `404 not_found`. | Fin |
| E4 | 2 | La solicitud no está `completed`: todavía se está trabajando en ella, o está rechazada, fallida o cancelada. | Responde `409 result_not_ready`, con su estado. | Fin |
| E5 | 3 | El resultado superó `RESULT_RETENTION_HOURS` y se borró. | Responde `410 result_expired`. | Fin |

## Reglas de negocio

| ID | Regla |
| --- | --- |
| RN-007 | Un solicitante solo ve sus propias solicitudes, salvo que tenga `transcriptions:read_all`. |
| RN-008 | Un resultado existe desde que se completa hasta `RESULT_RETENTION_HOURS` después. |
| RN-022 | `review` lista todos los tramos dejados fuera, por orden de tiempo; está vacío cuando no se dejó nada fuera. |

## Requisitos especiales

| ID | Cómo condiciona este caso de uso |
| --- | --- |
| RNF-005 | La ruta necesita `transcriptions:read`. |
| RNF-007 | Los resultados se borran tras `RESULT_RETENTION_HOURS`. |
| RNF-009 | El JSON sigue `docs/api/openapi.yaml`; la huella es la del JSON canónico de los segmentos, la misma que en los eventos. |

## Puntos de extensión

Ninguno.

## Escenarios

| ID | Camino | Resultado esperado | Cubierto por |
| --- | --- | --- | --- |
| S1 | Flujo principal, A1, A2 | WebVTT, SubRip, texto y JSON con las palabras cuando se pidieron | `tests/integration/transcriptions.spec.ts:99` |
| S2 | A3 | `review` en el resultado JSON, tal como se guardó y como en el evento | `tests/integration/transcriptions.spec.ts:159` |
| S3 | A3, nada dejado fuera | `review` vacío, también de un motor que no lo informa | `tests/integration/transcriptions.spec.ts:185` |
| S4 | E4 y E5 | `409` antes de completarse, `410` pasada la retención | `tests/integration/transcriptions.spec.ts:637` |
| S5 | E4, cancelada | Ningún resultado para una transcripción cancelada | `tests/integration/api-edges.spec.ts:132` |
| S6 | A1 | WebVTT con el texto escapado y marcas de idioma | `tests/unit/domain.spec.ts:64` |
| S7 | A2 | SubRip y texto plano | `tests/unit/domain.spec.ts:68` |
| S8 | Paso 4 | La misma huella que las partes del evento | `tests/integration/transcriptions.spec.ts:650` |

## Especificación

Fuente de verdad del comportamiento: [specification.puml](./specification.puml)

![Especificación](./specification.svg)
