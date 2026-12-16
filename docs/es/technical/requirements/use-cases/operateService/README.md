---
id: UC-008
name: operateService
title: Operar el servicio
actor: Operator
package: Operations
status: draft
origin: code
sourceOfTruth: code
requirement: RF-010, RF-011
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
| Actor | Operator |
| Paquete | Operations |
| Objetivo | Vigilar la cola, el motor y la salud, y mantener los datos dentro de su retención. |
| Tipo | Principal, de apoyo |
| Nivel | Objetivo de usuario |
| Requisito | RF-010, RF-011 |
| Entidades del dominio | Job, Call log, Request, Transcript |

## Contexto

Quien opera el servicio comprueba que está vivo y listo, cuánto trabajo espera y cuánto tarda, y lo lleno que está el motor. El servicio borra solo los datos antiguos y lanza una alerta cuando un trabajo falla del todo.

## Precondiciones

- Para las rutas de operaciones, una credencial con `operations:read`. Las rutas de salud están abiertas.

## Postcondiciones

- Éxito: El operador tiene las cifras; los datos antiguos se borran; el trabajo fallido se avisa.
- Fallo: Una base de datos que no responde hace que `/health/ready` responda `503`.

## Flujo principal

| Paso | Actor | Sistema |
| --- | --- | --- |
| 1 | Lee `/health/live` y `/health/ready`. | Responde si el proceso vive y si la base de datos responde. |
| 2 | Lee `/v1/operations/queue` y `/v1/operations/metrics`. | Cuenta los trabajos que esperan, se ejecutan, se reintentan o fallaron, por tipo, reutilizando los recuentos durante cinco segundos, y las duraciones de la última hora, como JSON o texto de Prometheus. |
| 3 | Lee `/v1/operations/engine`. | Responde los huecos, hilos, tamaño de lote, modelos e idiomas del motor. |
| 4 |  | Cada `RETENTION_INTERVAL_MS` borra lo que superó su retención, destino a destino y por lotes; una solicitud terminada deja una lápida durante `RETENTION_TOMBSTONE_DAYS`. |

## Flujos alternativos

| ID | Empieza en el paso | Condición | Comportamiento | Termina |
| --- | --- | --- | --- | --- |
| A1 | 1 | La base de datos no responde. | Responde `503`. | Fin |
| A2 | 4 | Un trabajo de una solicitud termina en `FAILED`. | Hace fallar la solicitud y publica `notification_generated`. | Fin |
| A3 | 4 | El motor rechaza el token del servicio, o un trabajo lo encuentra sin responder durante más de `ENGINE_UNAVAILABLE_GRACE_MS`. | Publica `notification_generated` (`engine_unauthorized` o `engine_unavailable`), como mucho una vez cada diez minutos por proceso; los trabajos siguen esperando. | Paso 4 |

## Reglas de negocio

| ID | Regla |
| --- | --- |
| RN-008 | Un resultado existe desde que se completa hasta `RESULT_RETENTION_HOURS` después. |
| RN-012 | Un trabajo que agota sus intentos hace fallar su solicitud y lanza `notification_generated`. |

## Especificación

Fuente de verdad del comportamiento: [specification.puml](./specification.puml)

![Especificación](./specification.svg)
