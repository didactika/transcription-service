---
id: UC-008
name: operateService
title: Operar el servicio
actor: Operator
package: Operations
status: draft
origin: code
sourceOfTruth: code
entryPoints: main.api, RETENTION_CLEANUP, GET /v1/operations/queue, GET /v1/operations/metrics, GET /v1/operations/engine, GET /health/live, GET /health/ready
requirement: RF-010, RF-011, RF-013
includes: 
extends: 
---

# UC-008 Operar el servicio

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | **Requisitos** | [Análisis](../../../analysis/use-cases/operateService/README.md) | [Diseño](../../../design/use-cases/operateService/README.md) | [Implementación](../../../implementation/use-cases/operateService/README.md) | [Pruebas](../../../implementation/use-cases/operateService/README.md#pruebas) |

## Información del caso de uso

| Campo | Valor |
| --- | --- |
| Actor | Operador |
| Actores secundarios | El orquestador que sondea las rutas de salud; quien escuche `notification_generated`. |
| Paquete | Operaciones |
| Objetivo | Vigilar la cola, el motor y la salud, atender las alertas y mantener los datos dentro de su retención. |
| Tipo | Principal, de apoyo |
| Nivel | Objetivo de usuario |
| Disparador | El operador lee una ruta de operaciones; el `worker` se queda sin trabajo (retención cada `RETENTION_INTERVAL_MS`, barrido de medios cada minuto); un trabajo termina en `FAILED`. |
| Requisito | RF-010, RF-011, RF-013 |
| Entidades del dominio | Trabajo, Solicitud, Transcripción, Mensaje |

## Contexto

Quien opera el servicio comprueba que está vivo y listo, cuánto trabajo espera y cuánto tarda, lo lleno que está el motor, cómo se reparten sus huecos y con qué frecuencia entra en bucle el modelo de voz. El servicio borra solo los datos antiguos y lanza una alerta cuando un trabajo falla definitivamente o el motor necesita ayuda.

## Interesados e intereses

| Interesado | Interés |
| --- | --- |
| Operador | Cifras baratas de leer con cualquier volumen; una alerta por problema, no una por trabajo; datos borrados a tiempo sin trabajo manual. |
| Solicitantes | Sus resultados y sus direcciones no se guardan más tiempo del prometido; un `request.uuid` pasado su retención nunca se reutiliza por error. |
| Orquestador | Respuestas de salud que nunca esperan por el límite de peticiones. |

## Precondiciones

- Para las rutas de operaciones, una credencial con `operations:read`. Las rutas de salud están abiertas.
- Para los contadores del motor, acceso a su red interna y su token.

## Postcondiciones

- Éxito: El operador tiene las cifras; los datos antiguos se borran, y una solicitud borrada deja una lápida; el trabajo fallido se avisa.
- Fallo: Una base de datos que no responde hace que `/health/ready` responda `503`; un motor que no responde hace que `/v1/operations/engine` responda `503`.

## Flujo principal

| Paso | Actor | Sistema |
| --- | --- | --- |
| 1 | Lee `/health/live` y `/health/ready`. | Responde que el proceso vive, y si la base de datos responde. |
| 2 | Lee `/v1/operations/queue`. | Cuenta los trabajos pendientes, en proceso, en reintento y fallidos, por tipo, con la antigüedad del pendiente más antiguo, reutilizando el recuento durante cinco segundos. |
| 3 | Lee `/v1/operations/metrics`, como JSON o, con `Accept: text/plain`, como texto de Prometheus. | Responde con los mensajes de la última hora, la cola y las llamadas al motor de la última hora por operación, con reintentos, fallos y tiempo medio. |
| 4 | Lee `/v1/operations/engine`. | Responde con los huecos, carriles, hilos, tamaño de lote, presupuesto de memoria, modelos e idiomas del motor, y cómo se reparte su trabajo: ventanas por solicitud, reserva de preparados, tubería y las solicitudes en cada paso. |
| 5 | Lee `/metrics` del motor, con su token. | El motor responde con sus contadores: medios preparados, ventanas, rechazos, fallos, trabajo abandonado, segundos de audio, de habla y de cálculo, y los bucles de repetición encontrados, recuperados y cortados. |
| 6 |  | Cada `RETENTION_INTERVAL_MS` el worker sin trabajo encola un `RETENTION_CLEANUP` por destino, que borra por lotes lo que superó su retención; una solicitud borrada deja una lápida durante `RETENTION_TOMBSTONE_DAYS`. |
| 7 |  | Cada minuto el worker sin trabajo vuelve a pedir los medios que no se dieron a tiempo, hace fallar las solicitudes sin peticiones restantes y encola los planes que faltan. |

## Flujos alternativos

| ID | Empieza en el paso | Condición | Comportamiento | Termina |
| --- | --- | --- | --- | --- |
| A1 | 6 | Un trabajo de una solicitud termina en `FAILED`. | Hace fallar la solicitud con el código que guardó el trabajo, o `retries_exhausted`, y publica `notification_generated` (`transcription_job_failed`) en la misma transacción. | Fin |
| A2 | 6 | Un trabajo que no pertenece a ninguna solicitud termina en `FAILED`. | Solo lanza la alerta. | Fin |
| A3 | 6 | El motor rechaza el token del servicio, o un trabajo lo encuentra sin responder durante más de `ENGINE_UNAVAILABLE_GRACE_MS`. | Publica `notification_generated` (`engine_unauthorized` o `engine_unavailable`), como mucho una vez cada diez minutos por tipo y proceso; los trabajos siguen esperando. | Paso 6 |
| A4 | 5 | `speech_engine_loops_cut_total` crece. | Los tramos dejados fuera se listan en el `review` de cada resultado (ver UC-005). | Fin |

## Flujos de excepción

| ID | Empieza en el paso | Condición | Comportamiento | Termina |
| --- | --- | --- | --- | --- |
| E1 | 1 | La base de datos no responde. | `/health/ready` responde `503`. | Fin |
| E2 | 2, 3, 4 | Sin credencial válida, sin `operations:read`, o superado el límite de peticiones. | Responde `401`, `403` o `429`. | Fin |
| E3 | 4 | El motor no responde. | Responde `503 engine_unavailable`. | Fin |
| E4 | 5 | Sin token del motor. | El motor responde `401`. | Fin |

## Reglas de negocio

| ID | Regla |
| --- | --- |
| RN-008 | Un resultado existe desde que se completa hasta `RESULT_RETENTION_HOURS` después. |
| RN-012 | Un trabajo que agota sus intentos hace fallar su solicitud y lanza `notification_generated`. |
| RN-019 | El reparto que se muestra en el paso 4 sigue la tubería y la reserva. |
| RN-020 | Los contadores de bucles siguen el umbral `ENGINE_LOOP_REPEATS`. |
| RN-023 | El barrido de medios vuelve a pedir y hace fallar las solicitudes sin peticiones restantes. |

## Requisitos especiales

| ID | Cómo condiciona este caso de uso |
| --- | --- |
| RNF-005 | Las rutas de operaciones necesitan `operations:read`; las rutas de salud están abiertas y nunca se limitan. |
| RNF-007 | La retención borra a tiempo los resultados, las solicitudes y los registros; el registro de auditoría nunca guarda contenido. |
| RNF-008 | Cada proceso valida sus variables al arrancar y lista todos los problemas. |

## Puntos de extensión

Ninguno.

## Escenarios

| ID | Camino | Resultado esperado | Cubierto por |
| --- | --- | --- | --- |
| S1 | Paso 2 | La cola contada sin los trabajos terminados, leída una vez cada pocos segundos | `tests/integration/request-lifecycle.spec.ts:286` |
| S2 | Paso 3 | Cada llamada al motor anotada con su duración | `tests/integration/transcriptions.spec.ts:685` |
| S3 | Paso 4 | Límites y solicitudes en cada paso mostrados con la capacidad | `tests/integration/window-scheduling.spec.ts:134`, `tests/integration/transcriptions.spec.ts:675` |
| S4 | Paso 5 | Los contadores de bucles en `/metrics` | `engine/tests/test_server.py:266` |
| S5 | Paso 6 | Cada destino barrido pasada su retención | `tests/integration/worker.spec.ts:27` |
| S6 | Paso 6, lápida | Un `request.uuid` pasado su retención no vuelve a transcribir nada | `tests/integration/request-lifecycle.spec.ts:154` |
| S7 | Paso 7 | Medios pedidos otra vez y solicitudes fallidas tras la última petición | `tests/integration/transcriptions.spec.ts:357` |
| S8 | Paso 7 | Un plan que falta para una solicitud en cola se vuelve a encolar | `tests/integration/transcriptions.spec.ts:405` |
| S9 | A1 | Solicitud fallida y `notification_generated` cuando uno de sus trabajos termina en `FAILED` | `tests/integration/worker.spec.ts:61` |
| S10 | A1 | Un trabajo que sigue pidiendo que se reintente se rinde en el techo de intentos | `tests/integration/worker.spec.ts:94` |
| S11 | A2 | Solo la alerta cuando falla un trabajo sin solicitud | `tests/integration/worker.spec.ts:85` |
| S12 | A3 | Espera a un operador y avisa cuando el motor rechaza el token; avisa pasado el margen | `tests/unit/requests.spec.ts:129`, `tests/unit/requests.spec.ts:136` |
| S13 | E2, salud | `429` tal como lo lista el contrato; las comprobaciones de salud nunca se limitan | `tests/integration/rate-limits.spec.ts:51` |
| S14 | Todos | Cada ruta del servicio está en el contrato, y ninguna otra | `tests/contract/openapi.spec.ts:110` |

## Especificación

Fuente de verdad del comportamiento: [specification.puml](./specification.puml)

### Lo que consulta el operador

![Lo que consulta el operador](./specification-watch.svg)

### Lo que hace el servicio por su cuenta

![Lo que hace el servicio por su cuenta](./specification.svg)
