---
title: API
summary: Todos los endpoints de la API HTTP, con su método, ruta, ámbito, parámetros y respuestas, agrupados por tema, y el enlace al documento OpenAPI.
order: 20
---

El servicio tiene una API HTTP, en su versión 1. Esta página enumera todos sus endpoints. El contrato completo, con todos los esquemas y ejemplos, es el [documento OpenAPI](asset:api/openapi.yaml).

## Convenciones

| Tema | Regla |
|---|---|
| Dirección base | El valor de `PUBLIC_BASE_URL`, por ejemplo `https://transcription.example.org` |
| Credencial | `Authorization: Bearer <service key or token>` en todas las rutas salvo las de estado de salud |
| Ámbitos | Cada endpoint exige un ámbito; véanse las tablas |
| Cuerpos | JSON, `content-type: application/json`. Los campos que no están en el contrato se rechazan |
| Identificadores | Todos los identificadores son `uuid`. Nunca se devuelve ningún identificador de la base de datos |
| Horas | ISO 8601 en UTC, según el reloj de la base de datos |
| Listas | HAL, como las escribe @didactika/prisma-autoread: `page`, `limit` o `cursor` de entrada; `data`, `pagination` y `_links` de salida |
| Errores | `application/problem+json` con un `code` estable. Véase [Errores](page:reference/errors) |
| Límite de peticiones | `RATE_LIMIT_PER_MINUTE` peticiones por minuto e identidad, y autenticaciones fallidas por minuto y dirección; después, `429 rate_limited`. Las rutas de estado de salud no se limitan |
| Visibilidad | Un solicitante solo ve sus propias solicitudes, salvo que tenga `transcriptions:read_all`, que lee las de otros pero nunca las cancela |
| Texto | Los textos libres no pueden contener caracteres NUL ni UTF-16 roto (media pareja suplente): `400 invalid_request` |

Todos los endpoints que necesitan una credencial pueden responder también `401 unauthorized`, `403 insufficient_scope` y `429 rate_limited`. Las tablas siguientes enumeran solo las demás respuestas.

## Resumen de los endpoints

| Método | Ruta | Ámbito | Qué hace |
|---|---|---|---|
| `POST` | `/v1/transcriptions` | `transcriptions:write` | Solicita una transcripción |
| `GET` | `/v1/transcriptions` | `transcriptions:read` | Lista las transcripciones, de la más reciente a la más antigua |
| `GET` | `/v1/transcriptions/{uuid}` | `transcriptions:read` | Lee una transcripción: estado, historial, idiomas y fallo |
| `DELETE` | `/v1/transcriptions/{uuid}` | `transcriptions:write` | Cancela una transcripción en la que todavía se está trabajando |
| `GET` | `/v1/transcriptions/{uuid}/result` | `transcriptions:read` | Lee el resultado en JSON, WebVTT, SubRip o texto sin formato |
| `GET` | `/v1/languages` | `transcriptions:read` | Los idiomas que transcribe el servicio, cada uno con su modelo |
| `GET` | `/v1/operations/engine` | `operations:read` | La capacidad del motor de voz |
| `GET` | `/v1/openapi.json`, `/v1/openapi.yaml` | `transcriptions:read` | El contrato de esta API HTTP (OpenAPI 3.1) |
| `GET` | `/v1/asyncapi.json`, `/v1/asyncapi.yaml` | `transcriptions:read` | El contrato de los mensajes del servicio (AsyncAPI 3.0) |
| `GET` | `/v1/operations/queue` | `operations:read` | El trabajo en espera y en curso, por tipo de trabajo |
| `GET` | `/v1/operations/metrics` | `operations:read` | Las métricas del servicio |
| `GET` | `/health/live` | Ninguno | El proceso está en marcha |
| `GET` | `/health/ready` | Ninguno | El proceso puede atender peticiones |

## Transcripciones

### Solicitar una transcripción

```http
POST /v1/transcriptions
```

Guarda la solicitud y pone en cola su plan en una sola transacción. El cuerpo es el mismo que el de la orden `transcribe_media`, sin su sobre.

| Campo del cuerpo | Obligatorio | Tipo | Significado |
|---|---|---|---|
| `request.uuid` | No | uuid | Lo elige el solicitante; si se omite, el servicio crea uno |
| `request.reference` | No | Texto, como máximo 200 caracteres | Texto opaco del solicitante, que se devuelve sin cambios. Sin secretos ni datos personales |
| `request.priority` | No | `high`, `normal`, `low` | Valor predeterminado: `normal` |
| `media.url` | Sí | Dirección, como máximo 4096 caracteres | Una dirección HTTPS que pueda leerse durante un tiempo |
| `media.content_type` | No | Texto, como máximo 255 caracteres | Tipo de medio, cuando se conoce |
| `media.duration_seconds` | No | Número mayor que 0 | Una indicación; el servicio mide el medio |
| `options.languages` | No | Lista de como máximo 16 códigos de idioma | Vacía: detecta entre todos. Uno: se toma tal cual. Varios: la detección elige entre ellos |
| `options.word_timestamps` | No | Booleano | Conserva el tiempo de cada palabra. Valor predeterminado: `false` |
| `options.segmentation.max_chars` | No | Número entero, de 10 a 1000 | Valor predeterminado: `SEGMENT_MAX_CHARS` |
| `options.segmentation.max_seconds` | No | Número mayor que 0, hasta 60 | Valor predeterminado: `SEGMENT_MAX_SECONDS` |
| `options.transcript_mode` | No | `verbatim`, `clean` | Estilo de la transcripción. `verbatim` (predeterminado) conserva muletillas, arranques en falso y repeticiones; `clean` los quita. Solo Cohere Transcribe 2.0 escribe `clean` |
| `options.region_max_seconds` | No | Número mayor que 0, hasta 600 | Tramo de habla más largo que el motor entrega a su modelo de una vez. Valor predeterminado: `REGION_MAX_SECONDS` del motor (28). El modelo lo acota: de 1 a 35 para Cohere Transcribe 2.0, de 1 a 30 para los demás |

```json
{
  "request": { "uuid": "5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11", "reference": "batch-2026-12/item-0042", "priority": "normal" },
  "media": { "url": "https://media.example.org/audio/lesson-01.m4a", "content_type": "audio/mp4" },
  "options": { "languages": [], "word_timestamps": false, "segmentation": { "max_chars": 84, "max_seconds": 6 } }
}
```

| Respuesta | Significado |
|---|---|
| `201` | La transcripción, en `queued` |
| `200` | El `request.uuid` ya existía: la transcripción tal como está, sin trabajo nuevo |
| `400 invalid_request` | El cuerpo no se ajusta al contrato |
| `409 request_uuid_taken` | Otro solicitante ya usó este `request.uuid`, también cuando quien llama tiene `transcriptions:read_all` |
| `409 request_uuid_expired` | Este `request.uuid` perteneció a una transcripción que ya superó su retención; solicite con uno nuevo |
| `413 payload_too_large` | El cuerpo supera `BODY_LIMIT_BYTES` |
| `415 unsupported_media_type` | El cuerpo no es `application/json` |
| `422 media_host_not_allowed` | No está permitido leer la dirección del medio |
| `422 option_unsupported` | El modelo del motor no admite `transcript_mode` o `region_max_seconds`; `allowed` indica qué puede enviarse en su lugar. No se guarda nada |

Un `transcript_mode` distinto de `verbatim`, o un `region_max_seconds`, se comprueba con el motor antes de guardar la transcripción. Si el modelo no lo admite, la respuesta indica qué admite, para los idiomas de la solicitud (todos los modelos del motor si la solicitud no indica ninguno):

```json
{
  "type": "https://transcription.example.org/problems/option-unsupported",
  "title": "Unprocessable request",
  "status": 422,
  "detail": "The model cannot write a clean transcript; it writes verbatim.",
  "code": "option_unsupported",
  "allowed": { "transcript_mode": ["verbatim"], "region_max_seconds": { "min": 1, "max": 30 } }
}
```

Es la única respuesta que indica qué admite un modelo. Si el motor no responde a la comprobación, la transcripción se acepta y el motor vuelve a comprobar las opciones antes de leer el medio: si no las admite, la transcripción termina `rejected` con `option_unsupported`; nunca se transcribe con otras opciones.

El mismo `request.uuid` pedido varias veces a la vez crea una sola transcripción: una respuesta es `201`, las demás del mismo solicitante `200` y las de otro solicitante `409`.

Guía: [Transcribir un medio](page:guides/transcribe-a-medium).

### Listar las transcripciones

```http
GET /v1/transcriptions?page=1&limit=50&status=completed&reference=batch-2026-12/item-0042
```

| Parámetro de consulta | Tipo | Significado |
|---|---|---|
| `page` | Número entero desde 1 en dígitos decimales, 1 por defecto | La página; no junto con `cursor` |
| `limit` | Número entero, de 1 a 200, en dígitos decimales, 50 por defecto | Tamaño de la página |
| `cursor` | Texto | El `pagination.nextCursor` de la página anterior; no junto con `page`. Un cursor alterado a mano responde `400` |
| `status` | Uno de los estados | Solo las transcripciones en este estado |
| `reference` | Texto, como máximo 200 caracteres | Solo las transcripciones con este `request.reference` |

| Respuesta | Significado |
|---|---|
| `200` | HAL: `data`, las transcripciones de la más reciente a la más antigua; `pagination`, con `page`, `limit`, `total`, `totalPages`, `hasNext`, `hasPrev` y, por cursor, `nextCursor`; `_links`, con `self`, `first`, `last`, `prev` y `next` por página, o `self` y `next` por cursor |
| `400 invalid_request` | Un parámetro no es válido, o llega `page` junto con `cursor` |

Por cursor la lista se cuenta una sola vez, en su primera página (`cursor=` vacío), y `total` viaja en el cursor. Es preferible para recorrer listas largas: una página por número salta todos los elementos anteriores.

### Leer una transcripción

```http
GET /v1/transcriptions/{uuid}
```

| Respuesta | Significado |
|---|---|
| `200` | La transcripción |
| `400 invalid_request` | `uuid` no es un uuid |
| `404 not_found` | No existe, o pertenece a otro solicitante |

El objeto transcripción:

| Campo | Tipo | Significado |
|---|---|---|
| `uuid` | uuid | El `request.uuid` |
| `reference` | Texto o `null` | El texto del solicitante |
| `priority` | `high`, `normal`, `low` | Orden en la cola |
| `source` | `api`, `order` | Cómo llegó la solicitud |
| `status` | `queued`, `awaiting_media`, `preparing`, `prepared`, `transcribing`, `assembling`, `completed`, `rejected`, `failed`, `canceled` | En qué punto está la solicitud |
| `stage` | `waiting_lane`, `reading`, `reading_again`, `retrying` o `null` | El paso dentro del estado |
| `waiting_for` | `pipeline`, `requester`, `engine_lane`, `engine_busy`, `engine_outage`, `operator`, `window_slot` o `null` | Qué espera; `null` mientras se está haciendo algo por ella |
| `media.host` | Texto | El host de la dirección. La dirección nunca se muestra |
| `media.content_type` | Texto o `null` | El tipo de medio indicado |
| `media.requests` | Número entero | Veces que se pidió la dirección con `media_requested` |
| `media.attempt` | Número entero | Veces que el motor empezó a leer el medio, incluidas las lecturas repetidas tras perderlo |
| `options` | Objeto | Las opciones de la solicitud |
| `language` | Texto o `null` | El idioma principal, una vez que el plan lo ha encontrado |
| `languages` | Lista | Cada uno con `language`, `speech_seconds`, `share`, `confidence`, `transcribed` |
| `duration_seconds` | Número o `null` | Duración del medio |
| `speech_seconds` | Número o `null` | Segundos de habla |
| `windows.total`, `windows.done`, `windows.running` | Números enteros | Avance; `running` cuenta las ventanas cuya llamada al motor está en curso |
| `failure` | Objeto o `null` | `reason_code`, `message`, `retryable`, `attempts`, `side` (`requester` para `rejected`, `service` para `failed`) |
| `history` | Lista | Cada estado con `at` y, cuando lo hay, `reason`: `media_requested`, `media_provided`, `media_expired`, `canceled`, `canceled_before_arrival` o un código de fallo |
| `created_at` | Hora | Cuándo se guardó la solicitud |
| `started_at` | Hora o `null` | Cuándo empezó la primera ventana |
| `finished_at` | Hora o `null` | Cuándo se completó, se rechazó, falló o se canceló |

Guía: [Seguir y cancelar](page:guides/follow-and-cancel).

### Cancelar una transcripción

```http
DELETE /v1/transcriptions/{uuid}
```

Equivale a la orden `cancel_transcription`. Una transcripción en la que todavía se está trabajando se cancela: sus trabajos aún no iniciados se omiten, se olvidan sus ventanas y la dirección de su medio, y el audio en caché se libera de inmediato. Una transcripción que ya terminó (completada, rechazada, fallida o cancelada) se deja como está, con su resultado, y la respuesta la muestra.

| Respuesta | Significado |
|---|---|
| `202` | La transcripción, en `canceled`, o tal como terminó si ya había terminado |
| `400 invalid_request` | `uuid` no es un uuid |
| `404 not_found` | No existe, o pertenece a otro solicitante, también cuando quien llama tiene `transcriptions:read_all` |

Cancelada varias veces, también a la vez, una transcripción se cancela una sola vez y `transcription_canceled` se publica una sola vez.

### Leer el resultado

```http
GET /v1/transcriptions/{uuid}/result?format=vtt&words=false
```

| Parámetro de consulta | Valores | Valor predeterminado | Significado |
|---|---|---|---|
| `format` | `json`, `vtt`, `srt`, `text` | `json` | Formato de la respuesta |
| `words` | `true`, `false` | `false` | Añade las palabras con sus tiempos al resultado JSON |

| Respuesta | Tipo de contenido | Significado |
|---|---|---|
| `200` | `application/json`, `text/vtt`, `application/x-subrip` o `text/plain` | El resultado |
| `400 invalid_request` | | Un parámetro no es válido |
| `404 not_found` | | La transcripción no existe, o pertenece a otro solicitante |
| `409 result_not_ready` | | La transcripción no se ha completado |
| `410 result_expired` | | El resultado superó su retención y se eliminó |

El resultado JSON:

| Campo | Tipo | Significado |
|---|---|---|
| `request.uuid`, `request.reference` | uuid, texto o `null` | La solicitud |
| `transcript.language` | Texto o `null` | Idioma principal; `null` cuando el medio no contiene habla |
| `transcript.languages` | Lista | Los idiomas encontrados |
| `transcript.duration_seconds` | Número | Duración del medio |
| `transcript.segment_count` | Número entero | Número de segmentos |
| `transcript.sha256` | 64 caracteres hexadecimales | SHA-256 del JSON canónico de los segmentos |
| `transcript.bytes` | Número entero | Tamaño de ese JSON canónico |
| `transcript.review` | Lista | Tramos que quedaron fuera de los segmentos para que alguien los revise, cada uno con `start_ms`, `end_ms` y `reason` (`repetition`: el modelo entró ahí en bucle); vacía si no hay ninguno |
| `transcript.segments` | Lista | Cada uno con `start_ms`, `end_ms`, `text` y, cuando no es el idioma principal, `language` |
| `transcript.words` | Lista | Con `words=true`: cada una con `start_ms`, `end_ms`, `text`, `language` |
| `metrics.compute_ms` | Número entero | Tiempo que el motor dedicó a las ventanas |
| `metrics.models` | Objeto | El modelo de cada idioma |
| `expires_at` | Hora | Cuándo se elimina el resultado |

Guía: [Leer el resultado](page:guides/read-the-result).

## Motor

### Listar los idiomas

```http
GET /v1/languages
```

```json
{
  "items": [
    { "language": "en", "model": "cohere-transcribe-2.0-nano" },
    { "language": "es", "model": "cohere-transcribe-2.0-nano" },
    { "language": "ru", "model": "whisper-large-v3-turbo" }
  ]
}
```

| Respuesta | Significado |
|---|---|
| `200` | Los idiomas que transcribe el servicio, en orden alfabético, cada uno con su modelo |
| `503 engine_unavailable` | El motor no responde en este momento |

### Leer la capacidad del motor

```http
GET /v1/operations/engine
```

| Campo | Tipo | Significado |
|---|---|---|
| `device` | Texto | Dónde se ejecutan los modelos; `cpu` |
| `cores` | Número entero | Núcleos que cuenta el motor |
| `slots` | Número entero | Tareas que el motor ejecuta a la vez |
| `slots_free` | Número entero | Ranuras libres en este momento |
| `prepare_slots`, `prepare_slots_free` | Número entero | Medios que se analizan a la vez, aparte de las ranuras, y cuántos de esos carriles están libres |
| `downloads`, `downloads_free` | Número entero | Medios que se descargan a la vez, aparte de las ranuras, y cuántos de esos carriles están libres |
| `threads_per_slot` | Número entero | Hilos de cada tarea |
| `batch_size` | Número entero | Regiones que se entregan juntas a un modelo |
| `memory_budget_bytes` | Número entero | Memoria con la que planifica el motor |
| `media_prepared` | Número entero | Medios cuyo audio está en la caché |
| `model` | Texto | El modelo principal |
| `language_model` | Texto | El modelo que identifica los idiomas |
| `language_routes` | Objeto | Idiomas que se envían a otro modelo |
| `models` | Lista | Todos los modelos elegidos, con los idiomas que transcribe cada uno en este motor |

| Respuesta | Significado |
|---|---|
| `200` | La capacidad en este momento |
| `503 engine_unavailable` | El motor no responde en este momento |

## Contratos

El servicio sirve sus propios contratos, para que un cliente, una pasarela o un portal de documentación los lea del despliegue al que va a llamar. Son los ficheros que se guardan en `docs/api` del repositorio, en JSON o en YAML.

### `GET /v1/openapi.json` y `GET /v1/openapi.yaml`

`200` con el documento OpenAPI 3.1 de esta API. Su `servers` es la dirección de este despliegue (`PUBLIC_BASE_URL`), de modo que una herramienta que lo cargue llama al servicio del que lo leyó.

### `GET /v1/asyncapi.json` y `GET /v1/asyncapi.yaml`

`200` con el documento AsyncAPI 3.0: las órdenes que el servicio atiende y los eventos que publica.

Las cuatro rutas piden el permiso `transcriptions:read`: quien puede leer del servicio puede leer sus contratos. Responden `404` cuando el despliegue no lleva los documentos (`CONTRACTS_DIR`).

## Operación

### Leer la cola

```http
GET /v1/operations/queue
```

`200` con `types`, una entrada por tipo de trabajo: `type`, `pending`, `processing`, `retrying`, `failed`, `oldest_pending_seconds`. Los trabajos terminados no se cuentan, y los recuentos se reutilizan durante cinco segundos.

### Leer las métricas

```http
GET /v1/operations/metrics
```

`200` con las cifras de la última hora: `messaging` (`window_seconds`, `published`, `consumed`, `retried`, `dead_lettered`, `reconnections`), `queue` (`pending`, `processing`, `failed`) y `engine_calls` (una lista con `operation`, `total`, `failed`, `average_ms`).

Con la cabecera `Accept: text/plain`, la respuesta contiene las mismas cifras en el formato de texto de Prometheus.

Guía: [Operación](page:guides/operations).

### Estado de salud

```http
GET /health/live
GET /health/ready
```

| Ruta | `200` | `503` |
|---|---|---|
| `/health/live` | `{"status": "ok"}` | No se usa |
| `/health/ready` | `{"status": "ok", "checks": {"database": "ok"}}` | `{"status": "unavailable", "checks": {"database": "unavailable"}}` |

## Cabeceras de todas las respuestas

| Cabecera | Valor |
|---|---|
| `cache-control` | `no-store` |
| `x-content-type-options` | `nosniff` |
| `referrer-policy` | `no-referrer` |
| `content-security-policy` | `default-src 'none'; frame-ancestors 'none'` |

## La interfaz del motor

El motor tiene una interfaz propia, `engine/v1`, que solo usa el plano de control, con el token compartido. No forma parte de la API pública y no es accesible desde fuera. Se enumera aquí para ayudar a leer los registros y las métricas.

| Método | Ruta | Qué hace |
|---|---|---|
| `GET` | `/engine/v1/health` | `200` cuando el modelo principal y el modelo de idiomas están cargados; `503` mientras se cargan. No necesita token |
| `GET` | `/engine/v1/capacity` | El plan y los modelos |
| `POST` | `/engine/v1/options` | Comprueba las opciones de una solicitud, `{languages, transcript_mode, region_max_seconds}`, frente a los modelos de sus idiomas: `204`, o `422 option_unsupported` con `allowed` |
| `POST` | `/engine/v1/media` | Prepara un medio: primero comprueba las opciones; después lee su audio y localiza sus regiones (no más largas que `region_max_seconds` si se indica) y sus idiomas |
| `POST` | `/engine/v1/media/{id}/windows` | Transcribe regiones de un medio preparado en `transcript_mode` (`verbatim` si no se indica); responde las palabras, el modelo de cada idioma y `review`, los tramos dejados fuera tras un bucle de repetición |
| `DELETE` | `/engine/v1/media/{id}` | Elimina el audio de un medio |
| `GET` | `/metrics` | Contadores del motor desde su arranque, entre ellos los bucles de repetición encontrados, recuperados y cortados |
