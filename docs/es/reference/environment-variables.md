---
title: Variables de entorno
summary: Todas las variables de los cuatro procesos del plano de control, del motor y del archivo de Compose, con su valor predeterminado, quién la lee, los valores que acepta y cuándo cambiarla.
order: 10
---

El servicio se configura únicamente mediante variables de entorno. Esta página las enumera todas.

Cómo leer las tablas:

- **La leen** nombra los procesos que usan la variable: `api`, `worker`, `subscriber`, `publisher` o el motor. Un proceso nunca exige una variable que no usa.
- **Valor predeterminado** es el valor que se usa cuando la variable no está definida. Un valor vacío cuenta como no definido. «Ninguno» significa que no hay valor predeterminado; «Obligatoria» significa que el proceso no arranca sin ella.
- Cada proceso comprueba sus variables al arrancar. Si falta un valor o es incorrecto, se detiene de inmediato y enumera todos los problemas.
- Las variables del plano de control y las del motor están separadas: el motor tiene su propia imagen y su propio entorno. Tres nombres existen en ambos lados y deben coincidir: `ENGINE_TOKEN` o `ENGINE_TOKEN_FILE`, `MEDIA_ALLOWED_HOSTS` y `ALLOW_PRIVATE_NETWORKS`.

En la instalación con Compose, el plano de control lee `transcription-service.env` y el motor lee `engine.env`. En Kubernetes proceden de los config maps `transcription-service-config` y `transcription-service-engine-config` y de los secretos.

## Plano de control

### Servicio

| Variable | Valor predeterminado | La leen | Valores | Qué hace |
|---|---|---|---|---|
| `SERVICE_NAME` | `transcription-service` | Todos | Texto | El nombre del servicio. En esta versión no cambia ningún comportamiento |
| `SERVICE_ENVIRONMENT` | `production` | Todos | `development`, `test`, `production` | El tipo de entorno. Determina el nivel de registro predeterminado y, fuera de `production`, los procesos leen además un archivo `.env`. Déjela en `production` en cualquier despliegue |
| `SERVICE_LOG_LEVEL` | `INFO` en producción, `DEBUG` en otro caso | Todos | `ERROR`, `WARN`, `INFO`, `DEBUG`, `VERBOSE`, `NONE` | Cuánto escribe cada proceso en su registro. Súbala a `DEBUG` para investigar un problema |

Cada proceso define `RUNTIME_NAME` por sí mismo al arrancar; no la defina. La imagen define `NODE_ENV=production`.

### Base de datos

| Variable | Valor predeterminado | La leen | Valores | Qué hace |
|---|---|---|---|---|
| `DATABASE_URL` | Se construye a partir de las variables `DB_*` | Todos | Una dirección que empieza por `postgres://` o `postgresql://` | La base de datos PostgreSQL del servicio. Defínala, o defina las variables `DB_*` siguientes |
| `DB_HOST` | `localhost` | Todos | Nombre de host | Host de la base de datos; solo se usa cuando `DATABASE_URL` no está definida |
| `DB_PORT` | `5432` | Todos | Puerto | Puerto de la base de datos; solo se usa cuando `DATABASE_URL` no está definida |
| `DB_NAME` | `transcription` | Todos | Texto | Nombre de la base de datos; solo se usa cuando `DATABASE_URL` no está definida |
| `DB_USERNAME` | `postgres` | Todos | Texto | Usuario; solo se usa cuando `DATABASE_URL` no está definida |
| `DB_PASSWORD` | `postgres` | Todos | Texto | Contraseña; solo se usa cuando `DATABASE_URL` no está definida. Cámbiela siempre |
| `DB_CONNECTION_LIMIT` | `10` | Todos | Número entero | Conexiones que abre como mucho el pool de cada proceso, también con `DATABASE_URL`; sin la variable, `connection_limit` de la dirección y, si no, 10. Auméntela para un worker con un `WORKER_CONCURRENCY` alto. Vea [Rendimiento de la cola y la base de datos](page:guides/queue-performance) |
| `DB_POOL_TIMEOUT` | `20` | Todos | Segundos | Cuánto espera una consulta a que quede libre una conexión del pool antes de fallar, también con `DATABASE_URL`; sin la variable, `pool_timeout` de la dirección y, si no, 20 |
| `DB_PGBOUNCER` | Sin definir | Todos | `true` | Asígnele `true` cuando `DB_HOST` sea un PgBouncer en modo transacción (con `DATABASE_URL`, añádale `pgbouncer=true`). Cada conexión se abre entonces sin `jit=off`, que PgBouncer rechaza como opción de arranque: desactive JIT para el rol (`ALTER ROLE ... SET jit = off`) |
| `DB_TRANSACTION_MAX_WAIT_MS` | `30000` | Todos | Número entero, como mínimo 1 | Espera máxima para iniciar una transacción de base de datos |
| `DB_TRANSACTION_TIMEOUT_MS` | `300000` | Todos | Número entero, como mínimo 1 | Duración máxima de una transacción de base de datos |

### API

| Variable | Valor predeterminado | La leen | Valores | Qué hace |
|---|---|---|---|---|
| `PUBLIC_BASE_URL` | Obligatoria | `api` | Una dirección `http://` o `https://` | La dirección por la que los clientes llegan al servicio. Se usa para construir el `type` de cada error. Asígnele la dirección pública |
| `APP_PORT` | `3000` | `api` | De 1 a 65535 | Puerto en el que escucha la API |
| `RATE_LIMIT_PER_MINUTE` | `600` | `api` | Número entero, como mínimo 1 | Peticiones por minuto permitidas a una identidad, y autenticaciones fallidas por minuto permitidas a una dirección; una dirección que lo supera se rechaza antes de comprobar ninguna credencial. Por encima, la API responde `429 rate_limited` |
| `BODY_LIMIT_BYTES` | `16777216` | `api` | Número entero, como mínimo 1024 | Tamaño máximo del cuerpo de una petición, 16 MiB por defecto. Los cuerpos de las peticiones de este servicio son pequeños; rara vez hay motivo para cambiarla |
| `TRUST_PROXY` | `false` | `api` | `true`, `false` | Lee la dirección del cliente de las cabeceras que añade un proxy inverso. Asígnele `true` solo cuando la API esté detrás de un proxy que usted controle; de lo contrario, quien llama podría falsear su dirección |
| `CORS_ORIGINS` | Vacía | `api` | Orígenes separados por comas | Orígenes web cuyas páginas pueden llamar a la API desde un navegador. Vacía, ese acceso queda desactivado |
| `EXTENSION_MODULES` | Vacía | `api` | Nombres separados por comas | Módulos de extensión que se cargan desde `src/modules/extensions/<name>/`. El servicio no incluye ninguno; déjela vacía salvo que haya construido los suyos |
| `CONTRACTS_DIR` | `docs/api` | `api` | Un directorio | De dónde se leen `openapi.yaml` y `asyncapi.yaml` para servirlos en `/v1/openapi.*` y `/v1/asyncapi.*`. La imagen los lleva en el lugar por defecto |

### Acceso

| Variable | Valor predeterminado | La leen | Valores | Qué hace |
|---|---|---|---|---|
| `AUTH_KEYS_FILE` | Ninguno | `api` | Ruta de un archivo | El archivo JSON de claves de servicio. Debe definirse al menos esta o `AUTH_JWT_ISSUER` |
| `AUTH_KEYS_RELOAD_SECONDS` | `30` | `api` | Número entero, como mínimo 1 | Cada cuánto, como mucho, se comprueba si el archivo de claves ha cambiado. Un valor más bajo hace que una clave revocada deje de funcionar antes |
| `AUTH_JWT_ISSUER` | Ninguno | `api` | Texto | El emisor de los tokens aceptados, que se compara con la claim `iss`. Definirla activa los tokens |
| `AUTH_JWT_AUDIENCE` | Ninguno | `api` | Texto | La audiencia que deben nombrar los tokens, que se compara con `aud`. Obligatoria junto con `AUTH_JWT_ISSUER` |
| `AUTH_JWT_JWKS_URL` | Ninguno | `api` | Una dirección `http://` o `https://` | Dónde publica el emisor sus claves públicas. Con `AUTH_JWT_ISSUER` es obligatoria esta o `AUTH_JWT_PUBLIC_KEY_FILE` |
| `AUTH_JWT_PUBLIC_KEY_FILE` | Ninguno | `api` | Ruta de un archivo | Un archivo con la clave pública del emisor, en JWKS o PEM. Úsela cuando el servicio no pueda llegar al emisor |
| `AUTH_JWT_ALGORITHMS` | `RS256,PS256,ES256,EdDSA` | `api` | Nombres separados por comas | Algoritmos de firma aceptados. Redúzcala al que use su emisor |
| `AUTH_JWT_SCOPE_CLAIM` | `scope` | `api` | Texto | Nombre de la claim que lleva los ámbitos. Cámbiela cuando su emisor use otro nombre |

### Conexión con el motor

| Variable | Valor predeterminado | La leen | Valores | Qué hace |
|---|---|---|---|---|
| `ENGINE_URL` | `http://engine:8090` | `api`, `worker` | Una dirección `http://` o `https://` | Dónde está el motor |
| `ENGINE_TOKEN_FILE` | Ninguno | `api`, `worker` | Ruta de un archivo | Archivo con el token compartido con el motor, de al menos 32 caracteres. Tiene prioridad sobre `ENGINE_TOKEN`. Una de las dos es obligatoria |
| `ENGINE_TOKEN` | Ninguno | `api`, `worker` | Texto, de al menos 32 caracteres | El propio token. Es preferible el archivo, que mantiene el secreto fuera del entorno |
| `ENGINE_TIMEOUT_MS` | `1800000` | `api`, `worker` | Número entero, como mínimo 1000 | Tiempo máximo que una llamada al motor puede pasar sin recibir un byte, 30 minutos por defecto. Auméntela solo para medios muy largos leídos de hosts lentos |
| `ENGINE_CALL_DEADLINE_MS` | `7200000` | `api`, `worker` | Número entero, como mínimo 1000 | Duración máxima de una llamada al motor en total, dos horas por defecto, además de `ENGINE_TIMEOUT_MS`. Pasado ese tiempo se cierra la conexión y el motor deja de trabajar en la llamada |
| `ENGINE_UNAVAILABLE_GRACE_MS` | `300000` | `api`, `worker` | Número entero, 0 o más | Cuánto tiempo puede un trabajo encontrar el motor sin responder (sin conexión, o 502, 503, 504) antes de que `notification_generated` (`engine_unavailable`) avise a los operadores. Los trabajos esperan sin gastar intentos mientras el motor no esté, hasta las seis horas que el worker permite a cualquier espera; después la solicitud falla con `engine_unavailable`. `0` avisa de inmediato |
| `ENGINE_CAPACITY_REFRESH_MS` | `60000` | `api`, `worker` | Número entero, como mínimo 1000 | Cada cuánto se vuelven a leer las ranuras del motor; el worker nunca le envía más llamadas a la vez |
| `ENGINE_BUSY_RETRY_MS` | `2000` | `api`, `worker` | Número entero, como mínimo 100 | Cuánto espera un trabajo cuando el motor está lleno y no indica cuánto esperar |

### Medios y transcripción

| Variable | Valor predeterminado | La leen | Valores | Qué hace |
|---|---|---|---|---|
| `MEDIA_ALLOWED_HOSTS` | Vacía | `api`, `worker`, `subscriber` | Hosts separados por comas | Hosts de los que puede proceder un medio. Vacía, permite cualquier host público. Asígnele los hosts de sus medios, con el mismo valor en el motor |
| `ALLOW_PRIVATE_NETWORKS` | `false` | `api`, `worker`, `subscriber` | `true`, `false` | Acepta HTTP y direcciones privadas. Solo para pruebas y redes cerradas |
| `WINDOW_SECONDS` | `600` | `api`, `worker`, `subscriber` | De 30 a 3600 | Duración de una ventana de trabajo. Redúzcala para que se repita menos tras una caída; auméntela para hacer menos llamadas al motor |
| `SEGMENT_MAX_CHARS` | `84` | `api`, `worker`, `subscriber` | De 10 a 1000 | Longitud máxima de un segmento en caracteres, para las solicitudes que no la indican |
| `SEGMENT_MAX_SECONDS` | `6` | `api`, `worker`, `subscriber` | De 1 a 60 | Duración máxima de un segmento en segundos, para las solicitudes que no la indican |
| `RESULT_RETENTION_HOURS` | `168` | `api`, `worker`, `subscriber` | Número entero, como mínimo 1 | Horas que se conserva un resultado después de completarse la transcripción |

### Worker

| Variable | Valor predeterminado | La leen | Valores | Qué hace |
|---|---|---|---|---|
| `WORKER_CONCURRENCY` | `0` | `worker` | De 0 a 256 | Ventanas que un worker ejecuta a la vez como mucho. `0`: tantas como ranuras tiene el motor. Un valor mayor se reduce a las ranuras |
| `WORKER_PLAN_CONCURRENCY` | `2` | `worker` | De 1 a 64 | Planes que un worker ejecuta a la vez, nunca más que las descargas del motor. Cada plan lee el audio de un medio |
| `WORKER_PIPELINE_REQUESTS` | `0` | `api`, `worker` | De 0 a 1000 | Solicitudes en la tubería como máximo (en `awaiting_media`, `preparing`, `prepared` o `transcribing`, más los planes tomados que aún no han empezado) antes de dejar entrar otra solicitud en cola, pedida por la API o por una orden. `0`: las ranuras del motor más la reserva preparada |
| `WORKER_PREPARED_RESERVE` | `0` | `api`, `worker` | De 0 a 1000 | Solicitudes a las que se mantiene pedido el medio, en preparación o preparadas esperando una ranura, para que una ranura nunca espere una descarga. `0`: tantas como ranuras tiene el motor, siguiéndolas cuando cambian |
| `WORKER_WINDOWS_PER_REQUEST` | `0` | `api`, `worker` | De 0 a 256 | Ventanas de una solicitud a la vez como máximo. `0`: reparto equitativo de las ranuras entre las solicitudes con ventanas en marcha o pendientes, las ranuras de más para las primeras por prioridad |
| `WORKER_MAX_ATTEMPTS` | `10` | `worker` | De 1 a 50 | Intentos de un trabajo antes de que haga fallar su solicitud |
| `WORKER_POLL_MIN_MS` | `500` | `worker` | Número entero, como mínimo 50 | Espera mínima entre dos consultas a la cola |
| `MEDIA_REQUEST_TIMEOUT_MS` | `600000` | `worker` | Número entero, como mínimo 10000 | Cuánto espera una solicitud ordenada sin la dirección de su medio a `provide_media` antes de volver a publicar `media_requested` |
| `MEDIA_REQUEST_ATTEMPTS` | `3` | `worker` | De 1 a 20 | Cuántas veces se pide el medio antes de que la solicitud se rechace con `media_unreachable` |
| `WORKER_POLL_MAX_MS` | `5000` | `worker` | Número entero, como mínimo 100 | Espera máxima entre dos consultas a la cola cuando está vacía. La reserva de un trabajo dura diez veces este valor y como mínimo cinco minutos |

### Retención

Todas las lee `worker`. Cada una es un número entero, como mínimo 1, salvo `RETENTION_INTERVAL_MS`, como mínimo 1000.

| Variable | Valor predeterminado | Qué hace |
|---|---|---|
| `RETENTION_INTERVAL_MS` | `3600000` | Cada cuánto se ponen en cola los trabajos de limpieza, una hora por defecto |
| `RETENTION_REQUEST_DAYS` | `30` | Días que se conserva una solicitud terminada; después deja una lápida |
| `RETENTION_TOMBSTONE_DAYS` | `365` | Días que se conserva la lápida de una solicitud eliminada; mientras tanto su `request.uuid` no puede usarse de nuevo |
| `RETENTION_FINISHED_JOB_DAYS` | `7` | Días que se conserva un trabajo terminado en la tabla de la cola |
| `RETENTION_FAILED_JOB_DAYS` | `30` | Días que se conserva un trabajo fallido, para investigarlo |
| `RETENTION_ENGINE_CALL_DAYS` | `30` | Días que se conserva el registro de llamadas al motor |
| `RETENTION_AUDIT_DAYS` | `365` | Días que se conserva el registro de auditoría |
| `RETENTION_MESSAGE_DAYS` | `7` | Días que se conserva un mensaje ya enviado o procesado |
| `RETENTION_METRIC_DAYS` | `30` | Días que se conservan las métricas de mensajería |

### Eventos y órdenes

| Variable | Valor predeterminado | La leen | Valores | Qué hace |
|---|---|---|---|---|
| `EVENTS_ENABLED` | `true` | Todos | `true`, `false` | Escribe los eventos en la bandeja de salida. Asígnele `false` cuando nadie consuma eventos ni se ejecute ningún `publisher`, para que la bandeja de salida no crezca |
| `EVENT_NAMESPACE` | `transcription` | Todos | Letras minúsculas, dígitos, puntos, guiones y guiones bajos | Prefijo de las claves de enrutamiento de las órdenes y los eventos |
| `EVENT_MAX_BYTES` | `1048576` | Todos | Número entero, como mínimo 4096 | Tamaño máximo de un evento. Un resultado mayor se publica en partes ordenadas. Redúzcala si su broker de mensajes limita los mensajes por debajo de 1 MiB |
| `RABBITMQ_URL` | Obligatoria | `publisher`, `subscriber` | Una dirección que empieza por `amqp://` o `amqps://` | El broker de mensajes. Con `amqps://`, la conexión se cifra con TLS y se comprueba el certificado del broker; úsela en cualquier despliegue que no sea una máquina de pruebas |
| `NODE_EXTRA_CA_CERTS` | Ninguno | `publisher`, `subscriber` | Ruta de un archivo PEM | Una variable del propio Node.js, que se lee al arrancar el proceso: autoridades de certificación adicionales en las que confiar. Defínala cuando el certificado del broker lo emita una autoridad de certificación privada, para que una conexión `amqps://` pueda comprobarlo |
| `EVENT_EXCHANGE` | `events` | `publisher`, `subscriber` | Los mismos caracteres que `EVENT_NAMESPACE` | El topic exchange de las órdenes y los eventos |
| `PUBLISH_INTERVAL_MS` | `2000` | `publisher` | Número entero, como mínimo 100 | Cada cuánto lee el `publisher` la bandeja de salida. Redúzcala para que los eventos lleguen antes |
| `PUBLISH_BATCH_SIZE` | `100` | `publisher` | De 1 a 10000 | Eventos enviados en cada lectura de la bandeja de salida |
| `OUTBOX_ORDER_RETRY_MS` | `60000` | `publisher` | 1000 o más | Espera antes de volver a enviar una orden cuyo receptor aún no tiene cola. Un hecho del servicio que nadie escucha no se vuelve a enviar: cuenta como publicado |
| `RESILIENTMQ_METRICS_ENABLED` | `true` | `publisher`, `subscriber` | `true`, `false` | Conserva las cifras de la biblioteca de mensajería que muestra `GET /v1/operations/metrics` |
| `ORDER_QUEUE` | `transcription.orders` | `subscriber` | Los mismos caracteres que `EVENT_NAMESPACE` | Cola de la que se leen las órdenes |
| `ORDER_RETRY_QUEUE` | `<ORDER_QUEUE>.retry` | `subscriber` | Los mismos caracteres que `EVENT_NAMESPACE` | Cola en la que una orden espera `ORDER_RETRY_DELAY_MS` antes de volver a intentarse |
| `ORDER_DEAD_LETTER_QUEUE` | `<ORDER_QUEUE>.dead` | `subscriber` | Los mismos caracteres que `EVENT_NAMESPACE` | Cola de las órdenes que agotaron sus intentos. Puede ser una sola cola compartida con otros servicios |
| `ORDER_PREFETCH` | `16` | `subscriber` | De 1 a 1000 | Órdenes que se toman del broker de mensajes a la vez |
| `ORDER_MAX_ATTEMPTS` | `5` | `subscriber` | De 1 a 100 | Intentos de una orden antes de que pase a la cola `ORDER_DEAD_LETTER_QUEUE` |
| `ORDER_RETRY_DELAY_MS` | `10000` | `subscriber` | Número entero, como mínimo 100 | Espera antes de volver a intentar una orden |

### Seguridad de los mensajes

Cada parte es opcional, está desactivada por defecto y se activa por sí sola. `api`, `worker` y `subscriber` firman lo que escriben en la bandeja de salida, y `subscriber` además comprueba las órdenes que recibe y abre sus campos sellados. El `publisher` solo envía mensajes que ya están firmados, por lo que no lee ninguna de estas variables. Cada archivo indicado se lee una vez, al arrancar el proceso: un archivo que falta o que contiene una clave de otro tipo detiene el proceso de inmediato. Véase [Seguridad](page:concepts/security) para saber de qué protege cada parte.

| Variable | Valor predeterminado | La leen | Valores | Qué hace |
|---|---|---|---|---|
| `EVENT_SIGNING_KEY_FILE` | Ninguno | `api`, `worker`, `subscriber` | Ruta de un archivo con una clave privada Ed25519 en PEM | Firma cada mensaje que el servicio escribe en su bandeja de salida. La huella de la clave viaja en la cabecera `x-signature-key` y la firma en `x-signature`. Vacía, los mensajes se envían sin firmar. Entregue el mismo archivo a los tres procesos |
| `EVENT_SIGNATURE_CHECK` | `off` | `api`, `worker`, `subscriber` | `off`, `verify`, `require` | Cómo se comprueba la firma de cada orden recibida. `off` no la mira. `verify` rechaza una orden firmada con una clave desconocida, con una clave que no puede firmar su tipo o con una firma que no se sostiene, y acepta las órdenes sin firmar. `require` rechaza además las órdenes sin firmar. Cualquier valor distinto de `off` necesita `EVENT_TRUSTED_KEYS_FILE` |
| `EVENT_TRUSTED_KEYS_FILE` | Ninguno | `api`, `worker`, `subscriber` | Ruta de un archivo JSON `{"keys":[{"name","public_key","types"}]}` | Las claves públicas Ed25519 cuyas firmas acepta el servicio, cada una con un nombre para el registro y, en `types`, los tipos de mensaje que puede firmar: un tipo exacto como `transcription.transcribe_media`, o un prefijo terminado en `*` como `transcription.*`. Si `types` está vacío o no aparece, la clave puede firmar cualquier tipo |
| `EVENT_RECIPIENT_KEYS_FILE` | Ninguno | `api`, `worker`, `subscriber` | Ruta de un archivo JSON `{"keys":[{"namespace","public_key"}]}` | La clave pública X25519 de cada destinatario, por su espacio de nombres. Un campo sensible que se envía a un destinatario de esta lista se sella para él; de lo contrario viaja en claro, protegido solo por TLS. Solo se usa la primera entrada de cada espacio de nombres. Los eventos de este servicio no llevan ningún campo sensible, así que en esta versión el archivo no cambia ninguno de ellos |
| `EVENT_ENCRYPTION_KEY_FILE` | Ninguno | `api`, `worker`, `subscriber` | Ruta de un archivo con una o varias claves privadas X25519 en PEM | Las claves que abren los campos sellados para este servicio, como `media.url` de `transcribe_media`. Mientras se rota una clave, incluya la nueva junto a la anterior. Un campo sellado que ninguna de estas claves abre hace que se rechace la orden, diga lo que diga `EVENT_ENCRYPTION_CHECK` |
| `EVENT_ENCRYPTION_CHECK` | `off` | `api`, `worker`, `subscriber` | `off`, `require` | `require` rechaza una orden en la que llegan en claro campos que el servicio espera sellados; en este servicio, `media.url` de `transcribe_media`. `off` los acepta en claro y sigue abriendo los que llegan sellados. `require` necesita `EVENT_ENCRYPTION_KEY_FILE` |

`node dist/main.keys.js --event-keys --namespace transcription` crea las dos claves privadas e imprime las entradas que los demás servicios añaden a sus archivos. [Eventos y órdenes](page:guides/events-and-orders) muestra el procedimiento completo.

## Motor

Todas las variables de esta parte las lee solo el motor.

### Conexión y acceso

| Variable | Valor predeterminado | Valores | Qué hace |
|---|---|---|---|
| `ENGINE_PORT` | `8090` | Número entero, como mínimo 1 | Puerto en el que escucha el motor |
| `ENGINE_TOKEN_FILE` | Ninguno | Ruta de un archivo | Archivo con el token compartido con el plano de control, de al menos 32 caracteres. Tiene prioridad sobre `ENGINE_TOKEN`. Una de las dos es obligatoria |
| `ENGINE_TOKEN` | Ninguno | Texto, de al menos 32 caracteres | El propio token |

### Modelos

| Variable | Valor predeterminado | Valores | Qué hace |
|---|---|---|---|
| `ENGINE_MODEL` | `cohere-transcribe-2.0-nano` | Un nombre del catálogo, o `fake` | El modelo principal. `fake` ejecuta un modelo sin pesos, para pruebas. Véase [Elegir un modelo](page:guides/choose-a-model) |
| `ENGINE_LANGUAGE_MODEL` | El modelo principal cuando es Cohere Transcribe; `whisper-tiny` en otro caso | Un nombre del catálogo | El modelo que identifica el idioma de cada región. Debe ser un modelo Whisper o Cohere |
| `ENGINE_LANGUAGE_ROUTES` | Vacía | Pares `language=model` separados por comas | Idiomas que se envían a un modelo distinto del principal, por ejemplo `ru=whisper-large-v3-turbo,uk=whisper-large-v3-turbo` |
| `MODELS_FILE` | Vacía | Ruta de un archivo JSON | Un catálogo propio que sustituye al incorporado. Véase [Añadir un modelo propio](page:guides/add-your-own-model) |
| `MODEL_DIR` | `/models` en la imagen y en la base de Kubernetes; `./models` cuando el motor se ejecuta fuera de ellas | Ruta de una carpeta | Dónde se guardan los pesos, una carpeta por modelo. Sitúela en un volumen persistente |

### Capacidad

| Variable | Valor predeterminado | Valores | Qué hace |
|---|---|---|---|
| `ENGINE_MEMORY_SHARE` | `0.9` | Número decimal, como mínimo 0.1 | Parte de la memoria del contenedor con la que planifica el motor. Las cifras de memoria del catálogo ya son picos medidos; el 10 % restante es el margen. Redúzcala si el contenedor se queda sin memoria; con `0.8` y el modelo predeterminado, un contenedor de 6 GiB tiene una sola ranura |
| `ENGINE_SLOTS` | `0` | Número entero; `0` significa planificado | Ventanas que el motor transcribe a la vez. Defínala solo después de medir |
| `ENGINE_PREPARE_SLOTS` | `1` | Número entero, al menos 1 | Medios que se analizan a la vez para encontrar su voz y sus idiomas, aparte de las ranuras; cada uno ocupa la memoria de análisis del modelo que identifica los idiomas (`analysis_memory_mb`, 768 MB con el modelo predeterminado), sea cual sea la duración del medio |
| `ENGINE_DOWNLOADS` | `0` | Número entero; `0` significa tantos como ranuras | Medios que se leen a audio a la vez, aparte de las ranuras; cada uno ocupa unos 64 MB y un núcleo (ffmpeg se ejecuta con `-threads 1`), que se descuentan antes de contar las ranuras |
| `ENGINE_ANALYSIS_THREADS` | `2` | Número entero, al menos 1 | Hilos de cada carril de análisis, con los que el modelo que identifica idiomas oye las regiones de un medio; el detector de voz usa uno de ellos. Los carriles juntos ocupan como máximo una cuarta parte de los núcleos. Cuando ese modelo es un Whisper que también transcribe, usa en su lugar los hilos de una ranura |
| `ENGINE_THREADS_PER_SLOT` | `0` | Número entero; `0` significa planificado | Hilos de cada ranura. Se planifican como los núcleos que dejan los carriles de análisis y las descargas, repartidos entre las ranuras, como máximo 8. Un valor fijado a mano solo deja sitio a los carriles de análisis, y las descargas comparten los núcleos de las ranuras; si no cabe se recorta, y el registro lo indica |
| `ENGINE_BATCH_SIZE` | `0` | Número entero; `0` significa planificado | Regiones que se entregan juntas a un modelo. Se planifica en el doble de los hilos con los que se planifican las ranuras (4, o `ENGINE_THREADS_PER_SLOT`), como máximo 16 |

El punto de trabajo del estudio es de 3 ranuras, 6 hilos por ranura y lotes de 4 para el modelo predeterminado en un contenedor de 20 núcleos y 8 GB; contando las descargas y el análisis, necesita `ENGINE_DOWNLOADS=1` y `ENGINE_ANALYSIS_THREADS=1` para no pasar de los 20 núcleos. Véase [Despliegue y dimensionamiento](page:guides/deployment-and-sizing#reproducir-el-punto-de-trabajo-del-estudio).

### Habla e idiomas

| Variable | Valor predeterminado | Valores | Qué hace |
|---|---|---|---|
| `REGION_MAX_SECONDS` | `28` | Número decimal, como mínimo 1 | Tramo de habla más largo que se entrega a un modelo de una vez. Redúzcala solo para un modelo propio que admita tramos más cortos. Una solicitud por la API puede fijar el suyo con `options.region_max_seconds`, dentro del clip del modelo |
| `ENGINE_LOOP_REPEATS` | `10` | Número entero: `0`, o como mínimo 2 | Menor número de repeticiones seguidas de una palabra, o de un grupo de hasta cuatro palabras, que el motor toma por un bucle de repetición del modelo. Un tramo con un bucle se decodifica de nuevo en dos partes, cortado donde empieza el bucle; si el bucle vuelve, sus palabras se dejan fuera, se conservan las de alrededor y el tramo se indica en `review` del resultado. El habla real también repite ("bla bla bla", ocho veces, no es un bucle); un modelo en bucle escribe la misma palabra cientos de veces. Las palabras se comparan sin mayúsculas, tildes ni puntuación. `0` desactiva la búsqueda; `1` hace que el motor se pare al arrancar |
| `LANGUAGE_CANDIDATES` | Vacío | Códigos de idioma separados por comas, como `es,en,fr,pt,it` | Los idiomas entre los que elige el motor cuando una solicitud no indica ninguno. Vacía, puede elegir cualquiera que sepa identificar y transcribir. Los idiomas que indica una solicitud tienen prioridad. Con un solo código no se detecta nada y todas las regiones lo toman. Un código que el motor no puede identificar y transcribir lo detiene al arrancar |
| `LANGUAGE_SAMPLE_SECONDS` | `10` | Número decimal, como mínimo 1 | Segundos que se escuchan de cada región para identificar su idioma. En el estudio, 10 segundos identificaron el idioma tan bien como 30 |
| `LANGUAGE_MIN_SPAN_SECONDS` | `4` | Número decimal, como mínimo 0 | Una región más corta que este valor toma el idioma que la rodea. `0` desactiva este comportamiento |

### Medios

| Variable | Valor predeterminado | Valores | Qué hace |
|---|---|---|---|
| `MEDIA_ALLOWED_HOSTS` | Vacía | Hosts separados por comas | Hosts que pueden entregar un medio; se comprueban de nuevo al leer el audio. A donde redirige uno de ellos no se le exige estar en la lista. Use el mismo valor que en el plano de control |
| `ALLOW_PRIVATE_NETWORKS` | `false` | `true`, `false` | Acepta HTTP y direcciones privadas. Solo para pruebas y redes cerradas |
| `MAX_MEDIA_SECONDS` | `43200` | Número entero, como mínimo 1 | Medio más largo que se acepta, 12 horas por defecto. Uno más largo se rechaza con `media_too_long` |
| `MEDIA_TIMEOUT_SECONDS` | `3600` | Número entero, como mínimo 1 | Tiempo máximo para leer el audio de un medio, una hora por defecto |
| `MEDIA_TIMEOUT_PER_SECOND` | `0.25` | Número decimal, como mínimo 0 | Segundos que puede durar la descarga por cada segundo de medio, una vez que ffprobe conoce su duración; la descarga se corta en `MEDIA_TIMEOUT_PER_SECOND` × duración + `MEDIA_TIMEOUT_MARGIN_SECONDS`, nunca más tarde que `MEDIA_TIMEOUT_SECONDS` |
| `MEDIA_TIMEOUT_MARGIN_SECONDS` | `120` | Número entero, como mínimo 1 | Segundos que se suman al tiempo proporcional de descarga; si no se conoce la duración del medio, solo se aplica `MEDIA_TIMEOUT_SECONDS` |
| `MEDIA_MAX_BYTES` | `21474836480` | Número entero, como mínimo 1 | Límite declarado del tamaño de un medio, 20 GiB por defecto. El motor lee y comprueba la variable; en la versión 1.0.0, los límites que se aplican al leer un medio son su duración y el tiempo de espera |

### Caché

| Variable | Valor predeterminado | Valores | Qué hace |
|---|---|---|---|
| `ENGINE_CACHE_DIR` | `/tmp/speech-engine` | Ruta de una carpeta | Dónde se guarda el audio de los medios con los que se está trabajando. Debe admitir escritura y ser lo bastante grande: unos 115 MB por hora de medio |
| `ENGINE_CACHE_TTL_SECONDS` | `21600` | Número entero, como mínimo 60 | El audio que no se usa durante este tiempo se elimina, aunque nunca se haya liberado. Seis horas por defecto |

### Para pruebas y ajuste fino

| Variable | Valor predeterminado | Valores | Qué hace |
|---|---|---|---|
| `ENGINE_DETECTOR` | Sin definir | `energy` | Sustituye el detector de voz por uno sencillo basado en el volumen. Solo para las pruebas del motor |
| `ONEDNN_PRIMITIVE_CACHE_CAPACITY` | `16`, que define el motor cuando se carga un modelo PyTorch y la variable no está definida | Número entero | Un ajuste de la biblioteca numérica que hay bajo PyTorch. No la toque salvo que esté ajustando el uso de memoria |
| `OMP_WAIT_POLICY` | `PASSIVE`, que define el motor cuando la variable no está definida | `PASSIVE`, `ACTIVE` | Los hilos de OpenMP (PyTorch y CTranslate2) duermen mientras esperan en lugar de girar |
| `GOMP_SPINCOUNT` | Sin definir | Número entero | Si se define, manda sobre `OMP_WAIT_POLICY`: cuánto gira un hilo de OpenMP antes de dormir |
| `OMP_NUM_THREADS`, `OPENBLAS_NUM_THREADS`, `RAYON_NUM_THREADS` | `1`, que define el motor cuando la variable no está definida | Número entero | Hilos de las bibliotecas a las que el plan no da hilos; los modelos reciben los suyos del plan |
| `TOKENIZERS_PARALLELISM` | `false`, que define el motor cuando la variable no está definida | `true`, `false` | Si los tokenizadores usan hilos propios |

## Archivo de Docker Compose

Estas variables las lee el propio Docker Compose, del shell o de un archivo `.env` situado junto a `docker-compose.yaml`. No son variables de los procesos.

| Variable | Valor predeterminado | Qué hace |
|---|---|---|
| `POSTGRES_PASSWORD` | Obligatoria | Contraseña del contenedor de PostgreSQL. Debe coincidir con la contraseña de `DATABASE_URL` |
| `RABBITMQ_PASSWORD` | `change-me` | Contraseña del contenedor de RabbitMQ. Debe coincidir con la contraseña de `RABBITMQ_URL` |
| `TRANSCRIPTION_PORT` | `3000` | Puerto del host en el que escucha la API |
| `TRANSCRIPTION_ENGINE_MEMORY` | `16g` | Límite de memoria del contenedor del motor, a partir del cual el motor planifica sus ranuras |
| `TRANSCRIPTION_ENGINE_CACHE_SIZE` | `20g` | Tamaño del espacio temporal del motor |
| `TRANSCRIPTION_IMAGE` | `ghcr.io/didactika/transcription-service:1.0.0` | Imagen de los cuatro procesos |
| `TRANSCRIPTION_MIGRATE_IMAGE` | `ghcr.io/didactika/transcription-service:1.0.0-migrate` | Imagen que aplica las migraciones de la base de datos |
| `TRANSCRIPTION_ENGINE_IMAGE` | `ghcr.io/didactika/transcription-service-engine:1.0.0` | Imagen del motor |
| `TRANSCRIPTION_ENV_FILE` | `./transcription-service.env` | Archivo con las variables del plano de control |
| `TRANSCRIPTION_ENGINE_ENV_FILE` | `./engine.env` | Archivo con las variables del motor |

## La configuración mínima

Para la API y un worker, sin eventos:

```bash
DATABASE_URL=postgresql://transcription:change-me@postgres:5432/transcription
PUBLIC_BASE_URL=https://transcription.example.org
AUTH_KEYS_FILE=/run/secrets/transcription-service/keys.json
ENGINE_URL=http://engine:8090
ENGINE_TOKEN_FILE=/run/secrets/transcription-service/engine-token
MEDIA_ALLOWED_HOSTS=media.example.org
EVENTS_ENABLED=false
```

Para el motor:

```bash
ENGINE_TOKEN_FILE=/run/secrets/transcription-service/engine-token
MEDIA_ALLOWED_HOSTS=media.example.org
MODEL_DIR=/models
```
