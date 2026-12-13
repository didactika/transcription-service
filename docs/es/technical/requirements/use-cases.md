---
title: Casos de uso
summary: Los seis casos de uso del servicio, solicitar, transcribir, seguir y leer, cancelar, ordenar y escuchar, y operar, cada uno con las reglas de negocio que lo rigen.
order: 20
---

# Casos de uso

Este documento indica quién usa el servicio y para qué. Cada caso enumera las reglas que lo rigen. Las reglas se numeran de `BR-1` a `BR-12` y se citan con esos números en [Trazabilidad](../implementation/traceability.md).

## Actores

| Actor | Quién |
|---|---|
| Solicitante | Una aplicación o una persona con una clave de servicio o un token |
| Servicio que envía órdenes | Un servicio que envía órdenes por el bus de mensajes y escucha los eventos |
| Operador | Quien ejecuta el servicio |

## UC-1 Solicitar una transcripción

El solicitante indica la dirección de un medio y, opcionalmente, su propio `request.uuid`, una `reference`, una prioridad, los idiomas esperados y la forma de los segmentos. El servicio comprueba la dirección, guarda la solicitud y pone en cola su plan.

| Regla | Enunciado |
|---|---|
| BR-1 | Un `request.uuid` repetido no crea trabajo nuevo |
| BR-2 | Se rechaza una dirección que no es HTTPS, que lleva credenciales, que apunta a una red privada o a un host fuera de `MEDIA_ALLOWED_HOSTS` |

## UC-2 Transcribir un medio

El worker hace que el motor lea el audio y localice el habla y sus idiomas. Corta el habla en ventanas entre regiones, hace que las ventanas se transcriban en paralelo y ensambla los segmentos.

| Regla | Enunciado |
|---|---|
| BR-3 | Los idiomas se localizan región a región. Un único idioma indicado en la solicitud lo fija; varios acotan la elección |
| BR-4 | Ningún segmento mezcla dos idiomas. Un idioma secundario sin modelo queda fuera y figura con `transcribed: false`. Solo falla, con `language_unsupported`, un medio en el que ninguno de sus idiomas tiene modelo |
| BR-5 | Un medio sin habla se completa sin segmentos |
| BR-6 | Un motor lleno hace esperar a un trabajo sin gastar un intento. Un motor que perdió el medio lo lee de nuevo |

## UC-3 Seguir y leer

El solicitante lee el estado y el historial de una solicitud, lista sus solicitudes por estado o por `reference` y lee el resultado en JSON, WebVTT, SubRip o texto.

| Regla | Enunciado |
|---|---|
| BR-7 | Un solicitante solo ve sus propias solicitudes, salvo que tenga el ámbito `transcriptions:read_all`. Cualquier otra solicitud responde `404` |
| BR-8 | Un resultado existe desde que se completa hasta `RESULT_RETENTION_HOURS` después |

## UC-4 Cancelar

El solicitante, o un servicio que envía órdenes, cancela una solicitud. Las ventanas no empezadas se omiten, el audio se libera y cualquier resultado se borra.

| Regla | Enunciado |
|---|---|
| BR-9 | Una cancelación que llega antes que su solicitud deja la solicitud cancelada, y la solicitud no crea trabajo cuando llega |

## UC-5 Ordenar y escuchar en el bus

Un servicio que envía órdenes envía `transcribe_media` o `cancel_transcription` y escucha los eventos. El resultado viaja completo en `transcription_completed`, en partes ordenadas cuando no cabe en `EVENT_MAX_BYTES`.

| Regla | Enunciado |
|---|---|
| BR-10 | Cada evento identifica su solicitud por `uuid` y `reference`, y por nada más |
| BR-11 | Un evento se publica si y solo si su cambio se guardó |

Una orden que no sigue su esquema se confirma y se registra, y nunca se reintenta.

## UC-6 Operar

El operador lee la cola, las métricas, la capacidad del motor y el historial de cualquier solicitud, y escala los workers y las ranuras del motor. El operador también elige los modelos que ejecuta el motor.

| Regla | Enunciado |
|---|---|
| BR-12 | Un trabajo que agota sus intentos hace fallar su solicitud y emite `notification_generated` |

Los resultados, las solicitudes, los trabajos, los mensajes y las métricas se eliminan una vez superada su retención.

## Documentos relacionados

- [Visión](./vision.md) da las necesidades a las que responden estos casos.
- [Arquitectura](../design/architecture.md) muestra las partes que los llevan a cabo.
- [Trazabilidad](../implementation/traceability.md) relaciona cada caso y cada regla con su código y sus pruebas.
