---
title: Eventos
summary: Todas las órdenes que acepta el servicio y todos los eventos que publica, con su clave de enrutamiento, cuándo se envían, sus campos y un ejemplo, y el enlace al documento AsyncAPI.
order: 30
---

El servicio acepta dos órdenes y publica seis eventos en un topic exchange de RabbitMQ. Esta página describe cada mensaje. El contrato completo es el [documento AsyncAPI](asset:api/asyncapi.yaml); la guía [Eventos y órdenes](page:guides/events-and-orders) muestra cómo usarlos.

## Convenciones

| Tema | Regla |
|---|---|
| Exchange | `EVENT_EXCHANGE`, `events` por defecto; un topic exchange duradero |
| Clave de enrutamiento | `<EVENT_NAMESPACE>.<name>`; `EVENT_NAMESPACE` es `transcription` por defecto |
| `type` de AMQP | Quien envía una orden le asigna la clave de enrutamiento |
| Cola de órdenes | `ORDER_QUEUE`, `transcription.orders` por defecto, vinculada con una clave de enrutamiento exacta por orden |
| Cuerpo | JSON en UTF-8, con los nombres de campo en snake_case |
| Sobre | `uuid` y `fired_at` en la raíz de cada mensaje |
| Identidad | Los eventos llevan `request.uuid` y, cuando la había, `request.reference`, y nada más de la solicitud |
| Tamaño | Ningún mensaje supera `EVENT_MAX_BYTES`, 1048576 bytes por defecto |
| Orden | No se acuerda ningún orden entre mensajes. Los consumidores comparan `fired_at` |
| Identificadores | Nunca viaja ningún identificador de la base de datos |
| Firma | Opcional, en las cabeceras `x-signature-key` y `x-signature` |

## Resumen de los mensajes

| Mensaje | Tipo | Clave de enrutamiento | Se envía cuando |
|---|---|---|---|
| `transcribe_media` | Orden | `transcription.transcribe_media` | Alguien quiere que se transcriba un medio |
| `provide_media` | Orden | `transcription.provide_media` | El solicitante da la dirección de un medio pedido con `media_requested` |
| `cancel_transcription` | Orden | `transcription.cancel_transcription` | Alguien ya no lo quiere |
| `media_requested` | Evento | `transcription.media_requested` | Una solicitud ordenada sin `media.url` llegó a su turno, o su dirección dejó de abrir el medio |
| `language_detected` | Evento | `transcription.language_detected` | El plan encontró los idiomas del habla |
| `transcription_started` | Evento | `transcription.transcription_started` | La primera ventana empezó su llamada al motor |
| `transcription_completed` | Evento | `transcription.transcription_completed` | El ensamblado guardó el resultado |
| `transcription_failed` | Evento | `transcription.transcription_failed` | La solicitud se rechazó o falló |
| `transcription_canceled` | Evento | `transcription.transcription_canceled` | Se aplicó una cancelación |
| `notification_generated` | Evento | `transcription.notification_generated` | Un trabajo en segundo plano terminó como fallido, o el motor necesita a un operador |

## El sobre

| Campo | Tipo | Significado |
|---|---|---|
| `uuid` | uuid | Identificador de este mensaje |
| `fired_at` | Hora, ISO 8601 UTC con milisegundos | Cuándo ocurrió |

## Cabeceras opcionales

Todo mensaje, orden o evento, puede llevar dos cabeceras AMQP con su firma. Solo están presentes cuando el emisor firma sus mensajes: este servicio lo hace cuando `EVENT_SIGNING_KEY_FILE` está definida.

| Cabecera | Tipo | Significado |
|---|---|---|
| `x-signature-key` | 32 caracteres hexadecimales | Huella de la clave de firma: los primeros 16 bytes del SHA-256 de su clave pública en bruto |
| `x-signature` | Texto en base64url | Firma Ed25519 sobre el JSON canónico (claves ordenadas, sin espacios) de `{"message_id", "payload", "type"}`: el `message_id` de AMQP, el cuerpo completo y el `type` de AMQP |

```json
{
  "x-signature-key": "a8d36fd8040a341c152ad0cc1e4657c0",
  "x-signature": "Wm9tZS1leGFtcGxlLXNpZ25hdHVyZS1vZi02NC1ieXRlcy1pbi1iYXNlNjR1cmwtZm9ybWF0LWZvci1kb2NzLW9ubHk"
}
```

El servicio comprueba las cabeceras de las órdenes que recibe según indique `EVENT_SIGNATURE_CHECK`; quien consume sus eventos las comprueba con su clave pública. Un campo también puede llegar sellado para su receptor, como `sealed:v1:<fingerprint>:<data>`. El único campo de este tipo es `media.url` de `transcribe_media`; los eventos del servicio no llevan ninguno. [Seguridad](page:concepts/security) explica ambas cosas.

## Órdenes

### `transcribe_media`

Guarda la solicitud y pone en cola su plan. Un `request.uuid` ya usado, también por una solicitud que superó su retención, no crea nada.

Deje fuera `media.url` para darla más tarde: la solicitud queda en cola y, cuando le llega el turno, `media_requested` la pide.

| Campo | Obligatorio | Tipo | Significado |
|---|---|---|---|
| `request.uuid` | Sí | uuid | Lo elige el solicitante. Permite reconocer la respuesta y hace que una orden repetida no cree trabajo nuevo |
| `request.reference` | No | Texto, como máximo 200 caracteres | Texto opaco del solicitante, que se devuelve sin cambios. Sin secretos ni datos personales |
| `request.priority` | No | `high`, `normal`, `low` | Ordena la cola. Valor predeterminado: `normal` |
| `media.url` | Sí | Dirección HTTPS, o esa dirección sellada (`sealed:v1:…`) | Dónde está el medio. Solo se leen hosts de `MEDIA_ALLOWED_HOSTS`. Una dirección sellada se abre con `EVENT_ENCRYPTION_KEY_FILE`; con `EVENT_ENCRYPTION_CHECK=require` debe llegar sellada |
| `media.content_type` | No | Texto | Tipo de medio, cuando se conoce |
| `media.duration_seconds` | No | Número | Una indicación; el servicio mide el medio |
| `options.languages` | No | Lista de códigos de idioma | Vacía: detecta entre todos. Uno: se toma tal cual. Varios: la detección elige entre ellos |
| `options.word_timestamps` | No | Booleano | Conserva el tiempo de cada palabra. Valor predeterminado: `false` |
| `options.segmentation` | No | `max_chars`, `max_seconds` | Forma de los segmentos |
| `options.transcript_mode` | No | `verbatim`, `clean` | Estilo de la transcripción. `verbatim` si no se indica. Un modelo que solo escribe `verbatim` termina la orden con `transcription_failed` y `option_unsupported`, antes de leer el medio |

Una orden admite también `region_max_seconds`, con los mismos límites que `POST /v1/transcriptions`; un valor que el modelo no admite termina la solicitud con `transcription_failed` y `option_unsupported`.

```json
{
  "uuid": "834247f9-d5d8-483b-91c1-190e8b100840",
  "fired_at": "2026-12-11T09:00:01.000Z",
  "request": { "uuid": "5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11", "reference": "batch-2026-12/item-0042", "priority": "normal" },
  "media": { "url": "https://media.example.org/audio/lesson-01.m4a", "content_type": "audio/mp4", "duration_seconds": 3605.2 },
  "options": { "languages": [], "word_timestamps": false, "segmentation": { "max_chars": 84, "max_seconds": 6 } }
}
```

Con dos idiomas esperados:

```json
{
  "uuid": "29a09220-05f3-44a7-97a3-742f71698fd9",
  "fired_at": "2026-12-11T10:00:01.000Z",
  "request": { "uuid": "17938d41-e758-4182-820d-b869657cb73d", "reference": "batch-2026-12/item-0043", "priority": "high" },
  "media": { "url": "https://media.example.org/audio/lesson-02.m4a" },
  "options": { "languages": ["es", "en"], "word_timestamps": true }
}
```

| Caso | Resultado |
|---|---|
| Un `request.uuid` repetido | No se crea trabajo nuevo |
| Una dirección que no está permitido leer | La solicitud falla de inmediato con `transcription_failed` |
| Un cuerpo que no sigue el esquema, o con texto que contiene caracteres NUL o UTF-16 roto en cualquier sitio (también en campos que esta versión no conoce) | Se confirma la recepción y se registra; nunca se reintenta; el inbox lo guarda una vez, con esos caracteres escritos como U+FFFD |
| Campos que esta versión no conoce, en cualquier nivel | Se omiten; la orden se acepta |
| Una firma o una dirección sellada que no supera las comprobaciones | Se confirma la recepción y se registra como rechazada; nunca se reintenta y ningún evento la responde |

### `provide_media`

La dirección del medio de una solicitud que se ordenó sin `media.url` y la pidió con `media_requested`. La solicitud pasa directamente a `preparing`, por delante de los planes de su prioridad que todavía esperan su turno, porque ya le había llegado el turno. `media.url` sigue las mismas reglas que en `transcribe_media` (hosts permitidos, puede llegar sellada). También la acepta una solicitud en transcripción que pidió una dirección nueva porque la anterior caducó: sus ventanas siguen con ella. Una orden para una solicitud que no espera su medio no hace nada; una dirección que no se puede leer hace que la solicitud se rechace. Cuando llegan varias `provide_media` para una solicitud antes de que tome una, cuenta la más reciente por `fired_at`, sea cual sea el orden de llegada: una dirección más antigua no cambia nada.

```json
{ "uuid": "4f1d8a2b-7c3e-4d0f-9a2b-3c4d5e6f7a81", "fired_at": "2026-12-11T12:00:02.000Z", "request": { "uuid": "6f2a8b1c-3d4e-4f5a-9b6c-7d8e9f0a1b2c" }, "media": { "url": "https://media.example.org/audio/lesson-03.m4a?expires=1797076800&signature=c2lnbmF0dXJlLWV4YW1wbGU", "content_type": "audio/mp4" } }
```

### `cancel_transcription`

Cancela la solicitud mientras todavía se está trabajando en ella: sus trabajos aún no iniciados se omiten, se olvidan sus ventanas y la dirección de su medio, el audio en caché se libera de inmediato y se publica `transcription_canceled`. Una solicitud que ya terminó (completada, rechazada, fallida o cancelada) se deja como está, con su resultado, y no se publica nada. Una cancelación que llega antes que su solicitud deja la solicitud cancelada (motivo `canceled_before_arrival` en el historial); una de una solicitud que ya superó su retención no hace nada.

| Campo | Obligatorio | Tipo | Significado |
|---|---|---|---|
| `request.uuid` | Sí | uuid | El `request.uuid` de la orden que se cancela |

```json
{
  "uuid": "b56cd760-d3f9-4280-a0d8-e7d1f7f5b4f7",
  "fired_at": "2026-12-11T09:03:09.500Z",
  "request": { "uuid": "ec786b8e-9100-44af-aea7-63057c93d17b" }
}
```

## Eventos

### `language_detected`

Se publica una vez por solicitud, cuando el plan ha recorrido las regiones de habla. No se publica para un medio sin habla.

| Campo | Tipo | Significado |
|---|---|---|
| `request` | `uuid`, `reference` | La solicitud |
| `language` | Código de idioma | El idioma principal, el mismo que el primero de `languages` |
| `languages` | Lista, de al menos un elemento | Idiomas encontrados, ordenados por `speech_seconds` |
| `languages[].language` | Código de idioma | El idioma |
| `languages[].speech_seconds` | Número | Segundos de habla en ese idioma |
| `languages[].share` | Número, de 0 a 1 | Proporción del habla en ese idioma |
| `languages[].confidence` | Número, de 0 a 1 | Seguridad de la detección |

```json
{
  "uuid": "e2e7c064-c934-4ee5-b6b1-ab8a54eb4d5b",
  "fired_at": "2026-12-11T09:00:39.800Z",
  "request": { "uuid": "5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11", "reference": "batch-2026-12/item-0042" },
  "language": "es",
  "languages": [{ "language": "es", "speech_seconds": 3120.4, "share": 1, "confidence": 0.97 }]
}
```

### `transcription_started`

Se publica cuando la primera ventana empieza su llamada al motor, lo que pasa la solicitud a `transcribing`.

| Campo | Tipo | Significado |
|---|---|---|
| `request` | `uuid`, `reference` | La solicitud |
| `transcription.duration_seconds` | Número | Duración del medio |
| `transcription.speech_seconds` | Número | Segundos de habla |
| `transcription.windows_total` | Número entero, como mínimo 1 | Ventanas en las que se dividió el trabajo |

```json
{
  "uuid": "6523de1d-ec46-4049-9547-3da874e4b5b6",
  "fired_at": "2026-12-11T09:00:41.120Z",
  "request": { "uuid": "5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11", "reference": "batch-2026-12/item-0042" },
  "transcription": { "duration_seconds": 3605.2, "speech_seconds": 3120.4, "windows_total": 6 }
}
```

### `transcription_completed`

Lo publica el ensamblado, con los segmentos. Un resultado que no cabe en un solo evento se publica como varios eventos, sus partes ordenadas.

| Campo | Tipo | Significado |
|---|---|---|
| `request` | `uuid`, `reference` | La solicitud |
| `transcript.language` | Código de idioma o `null` | Idioma principal; `null` cuando el medio no contiene habla |
| `transcript.languages` | Lista | Los idiomas encontrados, cada uno con `language`, `speech_seconds`, `share`, `confidence`, `transcribed` |
| `transcript.languages[].transcribed` | Booleano | `false` cuando ningún modelo cubre el idioma: su habla queda fuera |
| `transcript.duration_seconds` | Número | Duración del medio |
| `transcript.segment_count` | Número entero | Segmentos del resultado completo |
| `transcript.sha256` | 64 caracteres hexadecimales | SHA-256 del JSON canónico de la lista completa de segmentos |
| `transcript.bytes` | Número entero | Tamaño de ese JSON canónico |
| `transcript.review` | Lista | Tramos que quedaron fuera de los segmentos para que alguien los revise, cada uno con `start_ms`, `end_ms` y `reason` (`repetition`: el modelo entró ahí en bucle y volvió a hacerlo al decodificarlo de nuevo); igual en todas las partes, vacía si no hay ninguno |
| `transcript.part.index` | Número entero, desde 0 | Posición de esta parte |
| `transcript.part.count` | Número entero, como mínimo 1 | Número de partes |
| `transcript.segments` | Lista | Los segmentos de esta parte, en orden: `start_ms`, `end_ms`, `text` y `language`, este último solo cuando no es el idioma principal |
| `metrics.duration_ms` | Número entero | Tiempo que llevó el trabajo, desde la primera ventana hasta el ensamblado |
| `metrics.model` | Texto o `null` | El modelo del idioma principal |

El resultado completo en un solo evento:

```json
{
  "uuid": "f56d97bc-0591-4537-9900-492e0a90eb85",
  "fired_at": "2026-12-11T09:02:17.520Z",
  "request": { "uuid": "5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11", "reference": "batch-2026-12/item-0042" },
  "transcript": {
    "language": "es",
    "languages": [{ "language": "es", "speech_seconds": 3120.4, "share": 1, "confidence": 0.97, "transcribed": true }],
    "duration_seconds": 3605.2,
    "segment_count": 2,
    "sha256": "812a1ae9a82f314f31a0a65ff30d265ae94acc2ba73964b1b976e6d6cd0a4acb",
    "bytes": 170,
    "review": [],
    "part": { "index": 0, "count": 1 },
    "segments": [
      { "start_ms": 1200, "end_ms": 4380, "text": "Bienvenidos a la primera sesión del curso." },
      { "start_ms": 4600, "end_ms": 8120, "text": "Hoy veremos cómo se organiza el material." }
    ]
  },
  "metrics": { "duration_ms": 96400, "model": "cohere-transcribe-2.0-nano" }
}
```

Un medio sin habla:

```json
{
  "uuid": "9cdf740d-cfa6-42d6-a83d-f07e938b60c6",
  "fired_at": "2026-12-11T09:05:02.000Z",
  "request": { "uuid": "3e4f5a6b-7c8d-4e9f-8a0b-1c2d3e4f5a6b" },
  "transcript": {
    "language": null,
    "languages": [],
    "duration_seconds": 184,
    "segment_count": 0,
    "sha256": "4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945",
    "bytes": 2,
    "review": [],
    "part": { "index": 0, "count": 1 },
    "segments": []
  },
  "metrics": { "duration_ms": 3900, "model": null }
}
```

La guía muestra [un resultado en varias partes](page:guides/events-and-orders#un-resultado-en-varias-partes) y cómo unirlas.

### `transcription_failed`

Se publica cuando una solicitud se rechaza o falla: ante un fallo que no tiene arreglo o cuando se agotan los intentos.

| Campo | Tipo | Significado |
|---|---|---|
| `request` | `uuid`, `reference` | La solicitud |
| `failure.reason_code` | Uno de los códigos de [Errores](page:reference/errors#motivos-de-fallo) | El motivo |
| `failure.message` | Texto | Una frase para una persona |
| `failure.retryable` | Booleano | Si solicitar de nuevo, con una dirección nueva y un `request.uuid` nuevo, puede funcionar |
| `failure.attempts` | Número entero, desde 0 | Intentos del trabajo que falló |
| `failure.side` | `requester`, `service` | Quién tiene que actuar: `requester` para una solicitud rechazada (su dirección, su medio, sus idiomas), `service` para una fallida (el motor, intentos agotados, un resultado que no cabe en los eventos) |

```json
{
  "uuid": "f9ed19a0-bdc1-4eb9-8ce7-6583539182ca",
  "fired_at": "2026-12-11T09:00:07.300Z",
  "request": { "uuid": "7a1d2c3b-4e5f-4a6b-8c7d-9e0f1a2b3c4d", "reference": "order-100001" },
  "failure": { "reason_code": "media_access_denied", "message": "The address no longer gives access", "retryable": true, "attempts": 1, "side": "requester" }
}
```

Una orden cuya dirección no está permitido leer se rechaza antes de cualquier trabajo:

```json
{
  "uuid": "6264e35b-e764-4dbc-bd1b-386de3e8705a",
  "fired_at": "2026-12-11T09:20:00.150Z",
  "request": { "uuid": "1c6f4776-ed01-478a-a626-1cf7ecc1cb8c", "reference": "order-100003" },
  "failure": { "reason_code": "media_host_not_allowed", "message": "The host media.example.net is not in the list of allowed hosts.", "retryable": false, "attempts": 0, "side": "requester" }
}
```

### `transcription_canceled`

Se publica una vez que se ha aplicado una cancelación.

| Campo | Tipo | Significado |
|---|---|---|
| `request` | `uuid`, `reference` | La solicitud |

```json
{
  "uuid": "7638f595-8d85-483f-a109-8b2f33fc3652",
  "fired_at": "2026-12-11T09:03:10.000Z",
  "request": { "uuid": "ec786b8e-9100-44af-aea7-63057c93d17b", "reference": "order-100002" }
}
```

### `media_requested`

Una solicitud ordenada sin `media.url` ha llegado a su turno: su estado es `awaiting_media`. Responda con `provide_media`. Solo hay `WORKER_PIPELINE_REQUESTS` solicitudes a la vez en la tubería (por defecto, las ranuras del motor más una reserva preparada de otras tantas), así que un permiso de lectura corto dado ahora sigue siendo válido cuando se lee el medio. Sin respuesta, se vuelve a pedir cada `MEDIA_REQUEST_TIMEOUT_MS` (10 minutos); tras `MEDIA_REQUEST_ATTEMPTS` (3) preguntas la solicitud se rechaza con `media_unreachable`. Si la dirección dada deja de abrir el medio antes de que el motor lo lea (el permiso caducó mientras esperaba una ventana, o el motor se reinició y tiene que volver a leerlo), se pide otra con otro `media_requested`, contado dentro de los mismos `MEDIA_REQUEST_ATTEMPTS`; la última que no abre hace que la solicitud se rechace con `media_access_denied`.

```json
{ "uuid": "5a2e9b3c-8d4f-4e1a-ab3c-4d5e6f7a8b92", "fired_at": "2026-12-11T12:00:00.000Z", "request": { "uuid": "6f2a8b1c-3d4e-4f5a-9b6c-7d8e9f0a1b2c", "reference": "8c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f" }, "attempt": 1 }
```

### `notification_generated`

Un aviso para los operadores, que se publica cuando un trabajo en cola del servicio termina como fallido o cuando el motor necesita a un operador. Cada proceso emite el mismo aviso del motor como mucho una vez cada diez minutos.

| Campo | Tipo | Significado |
|---|---|---|
| `notification.kind` | Texto | `transcription_job_failed`: un trabajo agotó sus intentos. `engine_unauthorized`: el motor rechaza el token del servicio; los trabajos esperan sin hacer fallar sus solicitudes. `engine_unavailable`: un trabajo lleva más de `ENGINE_UNAVAILABLE_GRACE_MS` encontrando el motor sin responder; los trabajos siguen esperando |
| `notification.severity` | `warning`, `error` | `error` para un trabajo fallido |
| `notification.details_version` | Número entero | Versión de la forma de `details` |
| `notification.details.job_type` | Texto | El tipo de trabajo que falló |
| `notification.details.order` | Texto | El tipo de orden, en un trabajo `ORDER_INTAKE` |
| `notification.details.request_uuid` | uuid | La solicitud del trabajo |
| `notification.details.window` | Número entero | La ventana, en un trabajo de ventana |
| `notification.details.reason_code` | Texto | El motivo |
| `notification.details.attempts` | Número entero | Intentos realizados |
| `notification.details.message` | Texto | Lo que respondió el motor, en un aviso del motor |
| `notification.details.since` | Fecha y hora | Cuándo encontró el trabajo el motor ausente por primera vez, en `engine_unavailable` |

```json
{
  "uuid": "9a76b421-bd29-4f66-bc8a-821005a36844",
  "fired_at": "2026-12-11T09:12:44.010Z",
  "notification": {
    "kind": "transcription_job_failed",
    "severity": "error",
    "details_version": 1,
    "details": { "job_type": "TRANSCRIPTION_WINDOW", "request_uuid": "5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11", "window": 3, "reason_code": "engine_unavailable", "attempts": 10 }
  }
}
```

## Lo que nunca viaja

| Dato | Dónde leerlo |
|---|---|
| La dirección del medio | En ningún sitio una vez cerrada la solicitud; solo su host, a través de la API |
| Las palabras con sus tiempos | `GET /v1/transcriptions/{uuid}/result?words=true` |
| El historial de estados | `GET /v1/transcriptions/{uuid}` |
