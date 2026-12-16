---
title: Eventos y órdenes
summary: Cómo solicitar y cancelar transcripciones a través del bus de mensajes y consumir los eventos del servicio, con las claves de enrutamiento, un ejemplo completo de cada mensaje y las reglas sobre el orden.
order: 70
---

Todo lo que hace la API al solicitar y cancelar puede hacerse también a través de un *bus de mensajes*, un sistema que transporta mensajes entre programas sin que estos se llamen entre sí. El servicio usa RabbitMQ. Esta guía muestra cómo enviarle órdenes y cómo consumir lo que publica.

Existen dos tipos de mensaje:

| Tipo | Dirección | Significado |
|---|---|---|
| *Orden* | Usted → el servicio | Una petición para que haga algo: transcribir, cancelar |
| *Evento* | El servicio → quien escuche | Un hecho que ya ha ocurrido en el servicio |

Con órdenes y eventos, un cliente nunca necesita la API: el propio resultado viaja en un evento.

## Qué debe estar en marcha

| Requisito | Detalle |
|---|---|
| `EVENTS_ENABLED=true` | De lo contrario, el servicio no escribe eventos |
| `RABBITMQ_URL` | La dirección del broker de mensajes, `amqp://` o `amqps://` |
| El proceso `publisher` | Envía los eventos |
| El proceso `subscriber` | Lee las órdenes. No hace falta si solo consume eventos y solicita a través de la API |

En la instalación con Compose, estos procesos los arranca el perfil `events`. Véase [Instalación](page:getting-started/installation).

## Nombres y enrutamiento

RabbitMQ entrega un mensaje según su *clave de enrutamiento* (routing key), una etiqueta de texto, a través de un *exchange*, el punto en el que se publican los mensajes. El servicio usa un único *topic exchange*, que entrega cada mensaje a las colas vinculadas a su clave de enrutamiento.

| Ajuste | Valor predeterminado | Significado |
|---|---|---|
| `EVENT_EXCHANGE` | `events` | El topic exchange de las órdenes y los eventos |
| `EVENT_NAMESPACE` | `transcription` | Prefijo de todas las claves de enrutamiento |
| `ORDER_QUEUE` | `transcription.orders` | La cola de la que el `subscriber` lee las órdenes |

La clave de enrutamiento de un mensaje es `<EVENT_NAMESPACE>.<name>`. Con los valores predeterminados:

| Mensaje | Tipo | Clave de enrutamiento |
|---|---|---|
| `transcribe_media` | Orden | `transcription.transcribe_media` |
| `cancel_transcription` | Orden | `transcription.cancel_transcription` |
| `language_detected` | Evento | `transcription.language_detected` |
| `transcription_started` | Evento | `transcription.transcription_started` |
| `transcription_completed` | Evento | `transcription.transcription_completed` |
| `transcription_failed` | Evento | `transcription.transcription_failed` |
| `transcription_canceled` | Evento | `transcription.transcription_canceled` |
| `notification_generated` | Evento | `transcription.notification_generated` |

Todos los mensajes son JSON y tienen dos campos en su raíz, el *sobre*:

| Campo | Significado |
|---|---|
| `uuid` | Identificador de este mensaje |
| `fired_at` | Cuándo ocurrió, en ISO 8601 UTC con milisegundos |

Los eventos identifican su solicitud solo por `request.uuid` y, cuando la tenía, por `request.reference`. Ningún mensaje supera `EVENT_MAX_BYTES` (1 MiB por defecto).

## Enviar una orden

Publique en el exchange con:

- la clave de enrutamiento de la orden;
- la propiedad AMQP `type` con la misma clave de enrutamiento;
- un cuerpo JSON con el sobre y los mismos campos que acepta la API.

### `transcribe_media`

```json
{
  "uuid": "834247f9-d5d8-483b-91c1-190e8b100840",
  "fired_at": "2026-12-11T09:00:01.000Z",
  "request": { "uuid": "5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11", "reference": "batch-2026-12/item-0042", "priority": "normal" },
  "media": { "url": "https://media.example.org/audio/lesson-01.m4a", "content_type": "audio/mp4", "duration_seconds": 3605.2 },
  "options": { "languages": [], "word_timestamps": false, "segmentation": { "max_chars": 84, "max_seconds": 6 } }
}
```

Deje fuera `media.url` para darla más tarde: la solicitud queda en cola y, cuando le llega el turno, `media_requested` la pide.

`request.uuid` y `media.url` son obligatorios. Los campos son los de [Transcribir un medio](page:guides/transcribe-a-medium), con una diferencia: en una orden, `request.uuid` es obligatorio, porque es la única forma de reconocer los eventos que la responden.

`media.url` también puede llegar sellado para el servicio, como `sealed:v1:…`, de modo que solo el servicio pueda leer la dirección. La sección sobre cómo firmar y comprobar los mensajes, más abajo, muestra cómo hacerlo.

| Caso | Qué hace el servicio |
|---|---|
| La orden es válida | Guarda la solicitud y pone en cola su plan |
| Vuelve a llegar el mismo `request.uuid` | Nada: no se crea trabajo nuevo |
| El `request.uuid` perteneció a una solicitud que ya superó su retención | Nada: no se crea ninguna solicitud |
| No está permitido leer la dirección del medio | Guarda la solicitud como rechazada y publica `transcription_failed` con `media_host_not_allowed`, `attempts: 0` y `side: requester` |
| El cuerpo no sigue el contrato | Confirma la recepción del mensaje, lo escribe en el registro y nunca lo reintenta |

### `provide_media`

La dirección del medio de una solicitud que se ordenó sin `media.url` y la pidió con `media_requested`. La solicitud pasa directamente a `preparing`, por delante de los planes de su prioridad que todavía esperan su turno, porque ya le había llegado el turno. `media.url` sigue las mismas reglas que en `transcribe_media` (hosts permitidos, puede llegar sellada). También la acepta una solicitud en transcripción que pidió una dirección nueva porque la anterior caducó: sus ventanas siguen con ella. Una orden para una solicitud que no espera su medio no hace nada; una dirección que no se puede leer hace que la solicitud se rechace. Cuando llegan varias `provide_media` para una solicitud antes de que tome una, cuenta la más reciente por `fired_at`, sea cual sea el orden de llegada: una dirección más antigua no cambia nada.

```json
{ "uuid": "4f1d8a2b-7c3e-4d0f-9a2b-3c4d5e6f7a81", "fired_at": "2026-12-11T12:00:02.000Z", "request": { "uuid": "6f2a8b1c-3d4e-4f5a-9b6c-7d8e9f0a1b2c" }, "media": { "url": "https://media.example.org/audio/lesson-03.m4a?expires=1797076800&signature=c2lnbmF0dXJlLWV4YW1wbGU", "content_type": "audio/mp4" } }
```

### `cancel_transcription`

```json
{
  "uuid": "b56cd760-d3f9-4280-a0d8-e7d1f7f5b4f7",
  "fired_at": "2026-12-11T09:03:09.500Z",
  "request": { "uuid": "ec786b8e-9100-44af-aea7-63057c93d17b" }
}
```

Una solicitud en la que todavía se está trabajando se cancela: sus trabajos aún no iniciados se omiten, se olvidan sus ventanas y la dirección de su medio, se libera el audio que guarda el motor y el servicio publica `transcription_canceled`. Una solicitud que ya terminó (completada, rechazada, fallida o cancelada) se deja como está, con su resultado, y no se publica nada: para obtener otra transcripción, ordénela de nuevo con un `request.uuid` nuevo. Una cancelación de una solicitud que ya superó su retención no hace nada.

## Consumir los eventos

Declare una cola propia, vincúlela al exchange con las claves de enrutamiento que desee y consúmala. Para recibir todos los eventos del servicio, vincúlela con `transcription.*`.

### `language_detected`

Se publica una vez por solicitud, cuando el plan ha encontrado los idiomas del habla. No se publica para un medio sin habla.

```json
{
  "uuid": "1db273dc-18a2-426f-bccf-4d4b9a321c78",
  "fired_at": "2026-12-11T10:00:38.200Z",
  "request": { "uuid": "17938d41-e758-4182-820d-b869657cb73d", "reference": "batch-2026-12/item-0043" },
  "language": "es",
  "languages": [
    { "language": "es", "speech_seconds": 2496.3, "share": 0.8, "confidence": 0.96 },
    { "language": "en", "speech_seconds": 624.1, "share": 0.2, "confidence": 0.93 }
  ]
}
```

`language` es el idioma principal. `languages` está ordenado por segundos de habla; más de una entrada significa que el medio contiene varios idiomas.

### `transcription_started`

Se publica cuando un worker empieza la primera ventana.

```json
{
  "uuid": "6523de1d-ec46-4049-9547-3da874e4b5b6",
  "fired_at": "2026-12-11T09:00:41.120Z",
  "request": { "uuid": "5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11", "reference": "batch-2026-12/item-0042" },
  "transcription": { "duration_seconds": 3605.2, "speech_seconds": 3120.4, "windows_total": 6 }
}
```

### `transcription_completed`

Lo publica el ensamblado, con el resultado.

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
    "part": { "index": 0, "count": 1 },
    "segments": [
      { "start_ms": 1200, "end_ms": 4380, "text": "Bienvenidos a la primera sesión del curso." },
      { "start_ms": 4600, "end_ms": 8120, "text": "Hoy veremos cómo se organiza el material." }
    ]
  },
  "metrics": { "duration_ms": 96400, "model": "cohere-transcribe-2.0-nano" }
}
```

| Campo | Significado |
|---|---|
| `transcript.language`, `languages` | El idioma principal y todos los idiomas encontrados. `null` y una lista vacía para un medio sin habla |
| `transcript.segment_count` | Segmentos del resultado completo, no de esta parte |
| `transcript.sha256`, `bytes` | Huella y tamaño de la lista completa de segmentos |
| `transcript.part` | Posición de este evento entre las partes del resultado |
| `transcript.segments` | Los segmentos de esta parte, en orden |
| `metrics.duration_ms` | Tiempo que llevó el trabajo, desde la primera ventana hasta el ensamblado |
| `metrics.model` | El modelo del idioma principal; `null` para un medio sin habla |

Las palabras con sus tiempos nunca viajan en un evento. Léalas a través de la API.

### `transcription_failed`

```json
{
  "uuid": "f9ed19a0-bdc1-4eb9-8ce7-6583539182ca",
  "fired_at": "2026-12-11T09:00:07.300Z",
  "request": { "uuid": "7a1d2c3b-4e5f-4a6b-8c7d-9e0f1a2b3c4d", "reference": "order-100001" },
  "failure": { "reason_code": "media_access_denied", "message": "The address no longer gives access", "retryable": true, "attempts": 1, "side": "requester" }
}
```

Los códigos se explican en [Errores](page:reference/errors). `retryable: true` significa que una orden nueva, con un `request.uuid` nuevo y, si hace falta, una dirección nueva, puede funcionar. `side` indica quién tiene que actuar: `requester` cuando la solicitud se rechazó (su dirección, su medio o sus idiomas), `service` cuando el servicio no pudo terminarla. El servicio no vuelve a intentar la misma solicitud.

### `transcription_canceled`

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

Un aviso para los operadores. No va dirigido al solicitante. `kind` indica qué ocurrió: `transcription_job_failed`, un trabajo en segundo plano agotó sus intentos (`details.job_type` y, para una orden, `details.order` con su tipo); `engine_unauthorized`, el motor rechaza el token del servicio y los trabajos esperan a un operador; `engine_unavailable`, un trabajo lleva más de `ENGINE_UNAVAILABLE_GRACE_MS` encontrando el motor sin responder y sigue esperando. Cada proceso emite el mismo aviso del motor como mucho una vez cada diez minutos.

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

## Un resultado en varias partes

Un resultado largo puede no caber en un solo evento. En ese caso, el servicio publica varios eventos `transcription_completed` para la misma solicitud. Cada uno repite la descripción del resultado completo y lleva su propia serie de segmentos:

```json
{
  "uuid": "c1e2f6f3-dd7d-4f0f-b0aa-25172d323c81",
  "fired_at": "2026-12-11T13:41:10.000Z",
  "request": { "uuid": "7e9da412-2210-4f4f-a9aa-9cb56ba79f0c", "reference": "batch-2026-12/item-0107" },
  "transcript": {
    "language": "es",
    "languages": [
      { "language": "es", "speech_seconds": 31896.4, "share": 0.8, "confidence": 0.96, "transcribed": true },
      { "language": "en", "speech_seconds": 7974.1, "share": 0.2, "confidence": 0.93, "transcribed": true }
    ],
    "duration_seconds": 43200,
    "segment_count": 18240,
    "sha256": "4c15577f5ef2946bc81eed0e0cab522a0a25d6d83a8d693b53cb39a221c7904e",
    "bytes": 2411530,
    "part": { "index": 1, "count": 3 },
    "segments": [
      { "start_ms": 14402100, "end_ms": 14405800, "text": "Seguimos con la segunda parte de la sesión." },
      { "start_ms": 14406000, "end_ms": 14409300, "text": "Let us look at the second example.", "language": "en" }
    ]
  },
  "metrics": { "duration_ms": 1052000, "model": "cohere-transcribe-2.0-nano" }
}
```

Para reconstruir el resultado:

1. Guarde todas las partes de un `request.uuid` hasta tener `part.count` de ellas. Las partes pueden llegar en cualquier orden.
2. Una sus `segments` en el orden de `part.index`, empezando por 0.
3. Compruebe que el número de segmentos es `segment_count`.
4. Calcule la huella de la lista unida y compárela con `sha256`. [Leer el resultado](page:guides/read-the-result#comprobar-la-huella) muestra cómo hacerlo.

Un resultado que cabe en un solo evento tiene `part: { "index": 0, "count": 1 }`, de modo que el mismo código trata los dos casos.

## Cómo se toma una orden

El suscriptor guarda cada mensaje en su inbox e inscribe la orden en la cola del worker (`ORDER_INTAKE`), las órdenes que llegan juntas con una sola sentencia, y solo entonces la confirma. El worker aplica las órdenes inscritas por lotes de hasta 200, en una transacción: primero las cancelaciones, después `provide_media` y después las solicitudes nuevas. Así la cola del broker se vacía tan deprisa como llegan las órdenes, y una orden que desbloquea trabajo (una cancelación, un medio) nunca espera detrás de miles de otras.

Cada tipo de orden se aplica en conjunto, dentro de un punto de guardado (savepoint). Si eso falla, solo se deshacen sus propias escrituras y sus órdenes se aplican una a una (el suscriptor hace lo mismo al registrarlas: una orden que la base de datos rechaza nunca arrastra a las demás): una orden que falla se reintenta más tarde por separado, contando el intento y esperando cada vez más, mientras se aplican las demás. Una orden que agota sus intentos (`WORKER_MAX_ATTEMPTS`) hace fallar su solicitud con `transcription_failed` (`retries_exhausted`, `side: service`) y emite `notification_generated` con `job_type: ORDER_INTAKE` y `details.order`. Cuando el suscriptor se detiene, deja de tomar mensajes antes de escribir las órdenes que tiene en mano; usa un solo consumidor.

## Orden y repetición

El bus no garantiza que los mensajes lleguen en el orden en que se enviaron, ni que lleguen una sola vez. El servicio está preparado para ello, y un consumidor también debe estarlo.

| Regla | Qué significa para usted |
|---|---|
| No se acuerda ningún orden entre mensajes | `transcription_completed` puede llegar antes que `transcription_started`. Decida por `fired_at`, no por el orden de llegada |
| Un mensaje puede llegar dos veces | Reconózcalo por su `uuid` e ignore la repetición |
| Una orden puede enviarse dos veces | El servicio ignora la repetición, por el `uuid` del mensaje y por `request.uuid` |
| Una cancelación puede llegar antes que su solicitud | El servicio guarda la solicitud como cancelada (motivo `canceled_before_arrival` en el historial); cuando llega la orden de transcribir, no crea trabajo |
| Una cancelación puede llegar cuando su solicitud ya terminó | No cambia nada y no se publica nada; el resultado se conserva hasta que termina su retención |
| Un evento se publica si y solo si su cambio se guardó | Los eventos se escriben en la misma transacción de base de datos que el cambio y el `publisher` los envía después |

Un consumidor que guarda, para cada solicitud, el `fired_at` del evento más reciente que aplicó llega al mismo estado final sea cual sea el orden de llegada.

## Cuando una orden no puede procesarse

| Situación | Qué ocurre |
|---|---|
| El cuerpo no es válido, o un texto contiene caracteres NUL o UTF-16 roto | Se confirma la recepción de la orden y se registra. Nunca se reintenta |
| El cuerpo tiene campos que esta versión no conoce, en cualquier nivel | Se omiten y la orden se acepta, de modo que un emisor pueda añadir un campo antes de que este servicio lo lea |
| Su firma o un campo sellado no supera las comprobaciones | Se confirma la recepción de la orden y se registra como rechazada, con el motivo. Nunca se reintenta y ningún evento la responde |
| El procesamiento falla por un motivo pasajero, como que la base de datos esté caída | La orden pasa a la cola `ORDER_RETRY_QUEUE` (`<ORDER_QUEUE>.retry` por defecto) y vuelve tras `ORDER_RETRY_DELAY_MS` (10 segundos por defecto) |
| Ha fallado `ORDER_MAX_ATTEMPTS` veces (5 por defecto) | La orden pasa a la cola `ORDER_DEAD_LETTER_QUEUE` (`<ORDER_QUEUE>.dead` por defecto) y permanece allí hasta que la revise un operador |

## Firmar y comprobar los mensajes

Firmar los mensajes y sellar los campos sensibles es opcional y está desactivado por defecto. [Seguridad](page:concepts/security) explica de qué protege cada capa; esta sección muestra cómo activarlas.

Cada servicio que participa tiene dos pares de claves:

| Par de claves | La clave privada, que guarda el servicio | La clave pública, que se entrega a los demás |
|---|---|---|
| Firma, Ed25519 | `EVENT_SIGNING_KEY_FILE`: firma lo que publica el servicio | `EVENT_TRUSTED_KEYS_FILE` de los servicios que reciben sus mensajes |
| Cifrado, X25519 | `EVENT_ENCRYPTION_KEY_FILE`: abre los campos sellados para el servicio | `EVENT_RECIPIENT_KEYS_FILE` de los servicios que sellan campos para él |

### Paso a paso

1. Cree las claves del servicio. El comando no escribe nada en ningún sitio; solo imprime. `--namespace` es el `EVENT_NAMESPACE` del servicio.

   ```bash
   docker run --rm ghcr.io/didactika/transcription-service:1.0.0 node dist/main.keys.js --event-keys --namespace transcription
   ```

   Fuera de la imagen, desde una copia compilada, ejecute `node dist/main.keys.js --event-keys --namespace transcription`. Imprime cuatro partes:

   ```text
   EVENT_SIGNING_KEY_FILE of transcription (keep it secret):
   -----BEGIN PRIVATE KEY-----
   MC4CAQAwBQYDK2VwBCIEI…
   -----END PRIVATE KEY-----

   Entry for the EVENT_TRUSTED_KEYS_FILE of the services that take its messages (fingerprint 3f9a6c1e…):
   {
     "name": "transcription",
     "public_key": "-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEA…\n-----END PUBLIC KEY-----\n",
     "types": ["transcription.*"]
   }

   EVENT_ENCRYPTION_KEY_FILE of transcription (keep it secret):
   -----BEGIN PRIVATE KEY-----
   MC4CAQAwBQYDK2VuBCIEI…
   -----END PRIVATE KEY-----

   Entry for the EVENT_RECIPIENT_KEYS_FILE of the services that seal fields for it (fingerprint 7c21d0b4…):
   {
     "namespace": "transcription",
     "public_key": "-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VuAyEA…\n-----END PUBLIC KEY-----\n"
   }
   ```

2. Coloque cada parte en su sitio:

   | Parte impresa | Dónde va |
   |---|---|
   | La clave privada de firma | Un archivo propio procedente de un secreto de la plataforma, como `/run/secrets/transcription-service/event-signing.pem`. `EVENT_SIGNING_KEY_FILE` apunta a él en `api`, `worker` y `subscriber` |
   | La entrada para `EVENT_TRUSTED_KEYS_FILE` | La lista `keys` del archivo de claves de confianza de cada servicio que consume los eventos de este servicio |
   | La clave privada de cifrado | Otro archivo procedente de un secreto, como `/run/secrets/transcription-service/event-encryption.pem`. `EVENT_ENCRYPTION_KEY_FILE` apunta a él |
   | La entrada para `EVENT_RECIPIENT_KEYS_FILE` | El archivo de claves de destinatarios de cada solicitante que envía `transcribe_media`, para que selle `media.url` |

3. Cada solicitante crea sus propias claves con su propio espacio de nombres y le entrega la entrada de su clave de firma. Añádala al `EVENT_TRUSTED_KEYS_FILE` de este servicio y cambie su `types`: la entrada impresa permite a la clave firmar los tipos de su propio espacio de nombres, lo que sirve para los eventos que publica el solicitante, pero las órdenes que envía aquí llevan el espacio de nombres de este servicio. Enumere las órdenes que puede enviar:

   ```json
   {
     "keys": [
       {
         "name": "example-requester",
         "public_key": "-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEAq3Vx…\n-----END PUBLIC KEY-----\n",
         "types": ["transcription.transcribe_media", "transcription.provide_media", "transcription.cancel_transcription"]
       },
       {
         "name": "archive",
         "public_key": "-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEA9kLm…\n-----END PUBLIC KEY-----\n",
         "types": ["transcription.cancel_transcription"]
       }
     ]
   }
   ```

   El archivo de claves de destinatarios de un solicitante contiene entonces la entrada de este servicio:

   ```json
   {
     "keys": [
       { "namespace": "transcription", "public_key": "-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VuAyEAf2Hc…\n-----END PUBLIC KEY-----\n" }
     ]
   }
   ```

4. Defina las variables y reinicie `api`, `worker` y `subscriber`. Empiece comprobando las firmas sin rechazar las órdenes sin firmar:

   ```bash
   EVENT_SIGNING_KEY_FILE=/run/secrets/transcription-service/event-signing.pem
   EVENT_SIGNATURE_CHECK=verify
   EVENT_TRUSTED_KEYS_FILE=/run/secrets/transcription-service/event-trusted-keys.json
   EVENT_ENCRYPTION_KEY_FILE=/run/secrets/transcription-service/event-encryption.pem
   EVENT_ENCRYPTION_CHECK=off
   ```

5. Lea el registro del `subscriber`: una orden rechazada se registra como `Rejected the message <type> <id>: <reason>`. Cuando todos los solicitantes firmen sus órdenes y sellen `media.url`, asigne `EVENT_SIGNATURE_CHECK=require` y `EVENT_ENCRYPTION_CHECK=require` y reinicie de nuevo.

Los eventos del servicio llevan ahora las cabeceras `x-signature-key` y `x-signature`; la referencia [Eventos y órdenes](page:reference/events) las describe. Para cambiar una clave más adelante, siga la rotación que se explica en [Seguridad](page:concepts/security).

### Firmar o sellar sin el código de este servicio

Un solicitante escrito en otro lenguaje firma y sella del siguiente modo:

| Paso | Cómo |
|---|---|
| Firma | Ed25519 sobre el JSON canónico, con las claves ordenadas en todos los niveles y sin espacios, de `{"message_id", "payload", "type"}`: la propiedad AMQP `message_id`, el cuerpo completo y la propiedad AMQP `type`. Envíela en base64url en `x-signature`, y la huella de la clave en `x-signature-key` |
| Huella | Los primeros 16 bytes del SHA-256 de la clave pública en bruto, de 32 bytes, en hexadecimal en minúsculas |
| Campo sellado | Un par de claves X25519 nuevo para cada valor; el secreto compartido con la clave pública del receptor; una clave de 32 bytes obtenida con HKDF-SHA256, con la nueva clave pública seguida de la del receptor como sal y `event-field-v1` como información; AES-256-GCM con un nonce de 12 bytes y, como datos asociados, el tipo del mensaje, un salto de línea y la ruta del campo (`transcription.transcribe_media` y `media.url`) |
| Valor sellado | `sealed:v1:<huella de la clave del receptor>:` seguido, en base64url, de la nueva clave pública, el nonce, la etiqueta de 16 bytes y el texto cifrado, en ese orden |

El propio servicio asigna a la propiedad AMQP `message_id` de cada mensaje su `uuid`; hacer lo mismo mantiene ambos valores alineados.

## Ajustes

| Variable | Valor predeterminado | Proceso | Significado |
|---|---|---|---|
| `EVENTS_ENABLED` | `true` | Todos | Escribir los eventos en la bandeja de salida |
| `EVENT_NAMESPACE` | `transcription` | Todos | Prefijo de las claves de enrutamiento |
| `EVENT_MAX_BYTES` | `1048576` | Todos | Tamaño máximo de un evento |
| `RABBITMQ_URL` | | `publisher`, `subscriber` | El broker de mensajes |
| `EVENT_EXCHANGE` | `events` | `publisher`, `subscriber` | El topic exchange |
| `PUBLISH_INTERVAL_MS` | `2000` | `publisher` | Cada cuánto se lee la bandeja de salida |
| `PUBLISH_BATCH_SIZE` | `100` | `publisher` | Eventos enviados en cada lectura |
| `ORDER_QUEUE` | `transcription.orders` | `subscriber` | Cola de las órdenes |
| `ORDER_PREFETCH` | `16` | `subscriber` | Órdenes que se toman del bus a la vez |
| `ORDER_MAX_ATTEMPTS` | `5` | `subscriber` | Intentos antes de que una orden pase a `ORDER_DEAD_LETTER_QUEUE` |
| `ORDER_RETRY_DELAY_MS` | `10000` | `subscriber` | Espera entre intentos |
| `EVENT_SIGNING_KEY_FILE` | | `api`, `worker`, `subscriber` | Clave privada Ed25519 que firma lo que publica el servicio |
| `EVENT_SIGNATURE_CHECK` | `off` | `api`, `worker`, `subscriber` | `off`, `verify` o `require`: cómo se comprueban las firmas de las órdenes |
| `EVENT_TRUSTED_KEYS_FILE` | | `api`, `worker`, `subscriber` | Claves públicas de confianza y los tipos que puede firmar cada una |
| `EVENT_RECIPIENT_KEYS_FILE` | | `api`, `worker`, `subscriber` | Claves públicas de los destinatarios para los que se sellan campos |
| `EVENT_ENCRYPTION_KEY_FILE` | | `api`, `worker`, `subscriber` | Claves privadas X25519 que abren los campos sellados para el servicio |
| `EVENT_ENCRYPTION_CHECK` | `off` | `api`, `worker`, `subscriber` | `require` rechaza una orden cuyo `media.url` llega en claro |

Dé al servicio su propio usuario en el broker de mensajes, con permiso para publicar solo en su espacio de nombres y para leer solo sus propias colas, y use `amqps`. [Seguridad](page:concepts/security) muestra los permisos.

El contrato completo es el [documento AsyncAPI](asset:api/asyncapi.yaml). Todos los mensajes se describen también en la referencia [Eventos y órdenes](page:reference/events).
