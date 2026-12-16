---
title: Operación
summary: Cómo comprobar el estado de salud del servicio, leer su cola y sus métricas, averiguar qué ocurrió con una solicitud, entender los registros y la retención de los datos, y qué vigilar y sobre qué alertar.
order: 100
---

Esta guía está dirigida a quien mantiene el servicio en marcha día a día. Las llamadas bajo `/v1/operations` necesitan una credencial con el ámbito `operations:read`; las rutas de estado de salud no necesitan ninguna.

```bash
export TR=https://transcription.example.org
export AUTH="authorization: Bearer svk_monitoring.…"
```

## Dónde mirar

| Para saber | Dónde |
|---|---|
| Si está en marcha | `GET /health/live`, `GET /health/ready` |
| Qué está esperando | `GET /v1/operations/queue` |
| Cómo va | `GET /v1/operations/metrics` |
| Cuánto puede aceptar el motor | `GET /v1/operations/engine` |
| Qué idiomas hay | `GET /v1/languages` |
| Qué ocurrió con una solicitud | `GET /v1/transcriptions/{uuid}`, con `transcriptions:read_all` para ver las solicitudes de todos los solicitantes |

## Estado de salud

| Ruta | Responde `200` cuando | Úsela como |
|---|---|---|
| `GET /health/live` | El proceso de la API está en ejecución | Comprobación de actividad: reinicie el proceso cuando falle |
| `GET /health/ready` | La API puede llegar a la base de datos | Comprobación de disponibilidad: envíe tráfico solo cuando la supere |

```json
{ "status": "ok", "checks": { "database": "ok" } }
```

Cuando la base de datos no responde, `/health/ready` responde `503`:

```json
{ "status": "unavailable", "checks": { "database": "unavailable" } }
```

El motor tiene su propia ruta de estado de salud, `GET /engine/v1/health`, accesible solo dentro de la red del servicio. Responde `503` con `{"status": "loading"}` hasta que el modelo principal y el modelo de idiomas están en memoria, y después `200`. La base de Kubernetes la usa como sonda de arranque y de disponibilidad del motor.

El worker, el `subscriber` y el `publisher` no escuchan en ningún puerto. Su estado de salud se refleja en la cola y en las métricas.

## La cola

```bash
curl -H "$AUTH" $TR/v1/operations/queue
```

```json
{
  "types": [
    { "type": "TRANSCRIPTION_PLAN", "pending": 1, "processing": 2, "retrying": 0, "failed": 0, "oldest_pending_seconds": 4 },
    { "type": "TRANSCRIPTION_WINDOW", "pending": 18, "processing": 4, "retrying": 1, "failed": 0, "oldest_pending_seconds": 95 }
  ]
}
```

| Campo | Significado |
|---|---|
| `type` | El tipo de trabajo: `ORDER_INTAKE`, `TRANSCRIPTION_PLAN`, `TRANSCRIPTION_WINDOW`, `TRANSCRIPTION_ASSEMBLY`, `MEDIA_RELEASE` o `RETENTION_CLEANUP` |
| `pending` | Trabajos que esperan a un worker |
| `processing` | Trabajos que un worker tiene en este momento |
| `retrying` | Trabajos que fallaron y esperan a intentarse de nuevo |
| `failed` | Trabajos que terminaron como fallidos |
| `oldest_pending_seconds` | Cuánto tiempo lleva esperando el trabajo en espera más antiguo |

Solo se cuentan los trabajos que esperan, se ejecutan o fallaron; los terminados y los omitidos quedan fuera. Los recuentos se reutilizan durante cinco segundos, así que una lectura cada pocos segundos consulta la cola una sola vez.

Cómo leerla:

| Lo que ve | Lo que significa |
|---|---|
| `pending` de `TRANSCRIPTION_WINDOW` alto y estable, `oldest_pending_seconds` en aumento | Llega más trabajo del que hace el motor. Es normal durante un pico; si nunca baja, es una cuestión de dimensionamiento |
| `processing` por encima de cero durante mucho tiempo sin que nada se complete | Un worker murió con trabajos reservados. Se toman de nuevo cuando caduca su reserva, a los cinco minutos |
| `pending` de `TRANSCRIPTION_PLAN` estable mientras se ejecutan ventanas | Hay solicitudes esperando su turno en la tubería (`waiting_for: pipeline`). Es normal: como mucho se trabaja a la vez en `WORKER_PIPELINE_REQUESTS` |
| `retrying` en aumento | Las llamadas al motor fallan. Revise el motor |
| `failed` en aumento | Hay trabajos que agotan sus intentos. Cada uno produjo además un evento `notification_generated` |

## Métricas

```bash
curl -H "$AUTH" $TR/v1/operations/metrics
```

```json
{
  "messaging": { "window_seconds": 3600, "published": 120, "consumed": 40, "retried": 0, "dead_lettered": 0, "reconnections": 0 },
  "queue": { "pending": 18, "processing": 6, "failed": 0 },
  "engine_calls": [
    { "operation": "transcribe", "total": 64, "retrying": 1, "failed": 2, "average_ms": 41250 }
  ]
}
```

Las cifras cubren la última hora.

| Campo | Significado |
|---|---|
| `messaging.published` | Eventos enviados al bus de mensajes |
| `messaging.consumed` | Órdenes leídas del bus de mensajes |
| `messaging.retried` | Mensajes intentados de nuevo |
| `messaging.dead_lettered` | Órdenes que agotaron sus intentos y pasaron a la cola `ORDER_DEAD_LETTER_QUEUE` |
| `messaging.reconnections` | Veces que se restableció la conexión con el broker de mensajes |
| `queue.pending`, `processing`, `failed` | Trabajos de todos los tipos juntos |
| `engine_calls[].operation` | Lo que el servicio pidió al motor (por ejemplo `transcribe`): una entrada por operación |
| `engine_calls[].total`, `retrying`, `failed` | Llamadas al motor que cambiaron en la última hora, cuántas se siguen reintentando y cuántas fallaron del todo |
| `engine_calls[].average_ms` | Tiempo medio de una llamada al motor |

### Prometheus

Las mismas cifras en el formato de texto que lee Prometheus, con la cabecera `Accept: text/plain`:

```bash
curl -H "$AUTH" -H "accept: text/plain" $TR/v1/operations/metrics
```

```text
service_queue_pending 18
service_engine_calls_last_hour{operation="transcribe"} 64
```

| Métrica | Significado |
|---|---|
| `service_messages_published_last_hour`, `…_consumed_…`, `…_retried_…`, `…_dead_lettered_…`, `…_reconnections_…` | Las cifras de mensajería |
| `service_queue_pending`, `service_queue_processing`, `service_queue_failed` | La cola |
| `service_engine_calls_last_hour{operation="…"}` | Llamadas al motor |
| `service_engine_calls_retrying_last_hour{operation="…"}` | Llamadas al motor que se están reintentando |
| `service_engine_calls_failed_last_hour{operation="…"}` | Llamadas fallidas al motor |
| `service_engine_call_average_ms{operation="…"}` | Tiempo medio de una llamada |

Para recoger estas métricas, Prometheus necesita la credencial de tipo bearer.

### Los contadores propios del motor

El motor sirve en `GET /metrics` contadores acumulados desde su arranque, en su puerto interno y con el token del motor. Solo son accesibles desde dentro de la red del servicio.

| Contador | Significado |
|---|---|
| `speech_engine_media_prepared_total` | Medios preparados |
| `speech_engine_windows_total` | Ventanas transcritas |
| `speech_engine_refused_full_total` | Llamadas rechazadas porque todas las ranuras estaban ocupadas |
| `speech_engine_failures_total` | Llamadas que fallaron |
| `speech_engine_audio_seconds_total` | Segundos de audio leídos |
| `speech_engine_speech_seconds_total` | Segundos de habla transcritos |
| `speech_engine_compute_seconds_total` | Segundos dedicados a trabajar |
| `speech_engine_slots`, `speech_engine_slots_free` | Ranuras y ranuras libres |
| `speech_engine_prepare_slots_free`, `speech_engine_downloads_free` | Carriles libres para analizar y para descargar medios, aparte de las ranuras |
| `speech_engine_media_cached` | Medios cuyo audio está en la caché |
| `speech_engine_abandoned_total` | Trabajo detenido porque quien llamó colgó, por ejemplo al superar `ENGINE_CALL_DEADLINE_MS`; no es un fallo |
| `speech_engine_loops_found_total` | Bucles de repetición del modelo encontrados en las palabras de un tramo: la misma palabra o grupo de palabras repetido al menos `ENGINE_LOOP_REPEATS` veces |
| `speech_engine_loops_recovered_total` | Bucles que desaparecieron al decodificar su tramo de nuevo en dos partes |
| `speech_engine_loops_cut_total` | Bucles que volvieron: sus palabras se dejaron fuera y su tramo se indica en `review` del resultado |

## El motor

```bash
curl -H "$AUTH" $TR/v1/operations/engine
```

La respuesta se explica en [Ventanas y capacidad](page:concepts/windows-and-capacity#el-plan-de-capacidad-del-motor). Para la operación, los tres campos más importantes son estos:

| Campo | Qué vigilar |
|---|---|
| `slots_free` | Siempre en `0` junto con una cola larga: el límite es el motor |
| `slots` | Más bajo de lo esperado tras un cambio de modelo: el límite es la memoria |
| `media_prepared` | Mucho mayor que las solicitudes en curso: hay audio que espera a que venza su tiempo de vida para eliminarse |

Un `503` con `engine_unavailable` significa que la API no puede llegar al motor, o que el motor todavía está cargando sus modelos.

## Qué ocurrió con una solicitud

```bash
curl -H "$AUTH" $TR/v1/transcriptions/5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11
```

`history` enumera cada estado con su hora y, cuando importa, su motivo; `stage` y `waiting_for` indican qué está haciendo o esperando la solicitud en ese momento; `failure` da el motivo, el lado (`requester` o `service`) y el número de intentos. Una credencial con `transcriptions:read_all` lee las solicitudes de todos los solicitantes, también las que llegaron como órdenes.

En la base de datos, cada llamada al motor se guarda en la tabla `operations.engine_call` con su tipo (`prepare`, `transcribe`, `release`), su resultado o error y su duración, en una sola fila por llamada aunque se intente varias veces (`call_key`, `attempts`): `started` justo antes de enviar la llamada, lo que cuenta el intento; `retrying` tras un intento fallido mientras aún puede salir bien; `completed` cuando salió bien, y `failed` solo cuando ya nada la va a volver a llamar (su solicitud terminó, o su trabajo agotó sus intentos). Una respuesta que no es un intento (un motor lleno, un motor que no responde, un medio que el motor había perdido) deja la fila como estaba: solo hace esperar al trabajo, y el worker lo registra en su log. Un trabajo que no se hizo porque su solicitud terminó queda en `operations.process_queue` como `SKIPPED`, con `details.skippedReason`: `request_canceled`, `request_failed` (rechazada o fallida), `request_ended` o `window_gone`. La tabla `operations.audit_log` guarda quién solicitó o canceló cada transcripción a través de la API y cada acceso rechazado, sin contenido y sin credenciales.

## Registros

Cada proceso escribe su registro en su salida estándar; recójalo con las herramientas de su plataforma.

| Variable | Valores | Valor predeterminado |
|---|---|---|
| `SERVICE_LOG_LEVEL` | `ERROR`, `WARN`, `INFO`, `DEBUG`, `VERBOSE`, `NONE` | `INFO` cuando `SERVICE_ENVIRONMENT` es `production`; `DEBUG` en cualquier otro caso |

El motor imprime su plan al arrancar y una línea por cada modelo cargado:

```text
[engine] 16 cores, 30.0 GiB: 4 slots x 4 threads, batches of 8
[engine] model cohere-transcribe-2.0-nano loaded
```

No registra cada solicitud; sus contadores indican lo que ocurrió.

Un proceso que arranca con una variable incorrecta o ausente se detiene de inmediato y enumera todos los problemas que encontró.

## Retención

Un worker elimina por sí mismo los registros antiguos. Cada `RETENTION_INTERVAL_MS` (una hora por defecto) pone en cola un trabajo `RETENTION_CLEANUP` por cada tipo de registro, y cada trabajo elimina por lotes.

| Registro | Se conserva | Variable |
|---|---|---|
| Resultados | 168 horas tras completarse | `RESULT_RETENTION_HOURS` |
| Solicitudes terminadas | 30 días | `RETENTION_REQUEST_DAYS` |
| Trabajos terminados | 7 días | `RETENTION_FINISHED_JOB_DAYS` |
| Trabajos fallidos | 30 días | `RETENTION_FAILED_JOB_DAYS` |
| Registro de llamadas al motor | 30 días | `RETENTION_ENGINE_CALL_DAYS` |
| Registro de auditoría | 365 días | `RETENTION_AUDIT_DAYS` |
| Mensajes ya enviados o procesados | 7 días | `RETENTION_MESSAGE_DAYS` |
| Métricas de mensajería | 30 días | `RETENTION_METRIC_DAYS` |
| Audio en la caché del motor | 6 horas sin uso | `ENGINE_CACHE_TTL_SECONDS` |
| Lápidas de solicitudes eliminadas | 365 días | `RETENTION_TOMBSTONE_DAYS` |

Una solicitud terminada que se elimina tras `RETENTION_REQUEST_DAYS` deja una lápida en `transcription.request_tombstone`: su `uuid`, propietario, estado y hora de fin. Mientras se conserva, una orden `transcribe_media` repetida con ese `request.uuid` no crea nada y la API responde `409 request_uuid_expired`.

Para que se aplique la retención debe ejecutarse al menos un worker.

## Alertas

El servicio emite sus alertas por sí mismo, como el evento `notification_generated`: cuando un trabajo en segundo plano termina como fallido (`transcription_job_failed`), cuando el motor rechaza el token del servicio (`engine_unauthorized`) y cuando un trabajo lleva más de `ENGINE_UNAVAILABLE_GRACE_MS` encontrando el motor sin responder (`engine_unavailable`). Cada proceso emite el mismo aviso del motor como mucho una vez cada diez minutos.

```json
{
  "notification": {
    "kind": "transcription_job_failed",
    "severity": "error",
    "details_version": 1,
    "details": { "job_type": "TRANSCRIPTION_WINDOW", "request_uuid": "5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11", "window": 3, "reason_code": "engine_unavailable", "attempts": 10 }
  }
}
```

Vincule una cola a la clave de enrutamiento `transcription.notification_generated` y envíe lo que llegue a su sistema de alertas. Esto requiere `EVENTS_ENABLED=true` y el `publisher`.

Otras condiciones que merecen una alerta, a partir de las rutas anteriores:

| Condición | Origen | Causa probable |
|---|---|---|
| `/health/ready` falla | Estado de salud | La base de datos está caída o no es accesible |
| `/v1/operations/engine` responde `503` | Motor | El motor está caído, cargando o no es accesible |
| `oldest_pending_seconds` por encima de lo aceptable | Cola | Falta capacidad del motor, o no hay ningún worker en ejecución |
| Trabajos `failed` por encima de cero | Cola | Consulte los eventos `notification_generated` |
| `engine_calls.failed` en aumento | Métricas | El motor falla o los medios no pueden leerse |
| `messaging.dead_lettered` por encima de cero | Métricas | Hay órdenes que no pudieron procesarse esperando en `ORDER_DEAD_LETTER_QUEUE` (`<ORDER_QUEUE>.dead` por defecto) |
| `messaging.reconnections` en aumento | Métricas | El broker de mensajes, o la red hasta él, es inestable |
| Solicitudes con `waiting_for: operator` | API | El motor rechaza el token del servicio: revise `ENGINE_TOKEN` o `ENGINE_TOKEN_FILE` en ambos lados |
| Los eventos se detienen mientras las solicitudes se completan | Bus | El `publisher` está caído; los eventos esperan en la bandeja de salida y se envían cuando vuelve |

## Copias de seguridad

El estado del servicio está en PostgreSQL: solicitudes, cola, resultados hasta que caducan y bandeja de salida. Haga copias de seguridad de la base de datos. Los pesos de los modelos pueden descargarse de nuevo y la caché de audio es temporal, así que ninguno de los dos necesita copia de seguridad.

Hay más síntomas y sus causas en [Resolución de problemas](page:guides/troubleshooting).
