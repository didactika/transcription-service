---
title: Cómo funciona
summary: La vida de una solicitud desde el momento en que se pide hasta el momento en que se elimina su resultado, con cada estado, proceso y tipo de trabajo, y qué ocurre ante fallos y reinicios.
order: 10
---

Una transcripción nunca se hace como una sola tarea larga. Se divide en *trabajos* pequeños (unidades de trabajo guardadas en una cola), y cada trabajo puede ejecutarse en cualquier worker y repetirse por separado. Esta página sigue una solicitud a través de todos ellos.

## El recorrido de una solicitud

```text
requester ──POST /v1/transcriptions or order transcribe_media──► api / subscriber ──► request + TRANSCRIPTION_PLAN
worker ──TRANSCRIPTION_PLAN──► engine: read the audio, find the speech and its languages
       ──► one TRANSCRIPTION_WINDOW per window of about ten minutes        ──► language_detected
worker ──TRANSCRIPTION_WINDOW (in parallel)──► engine: transcribe its regions ──► transcription_started
worker ──TRANSCRIPTION_ASSEMBLY──► segments, fingerprint, result          ──► transcription_completed
worker ──MEDIA_RELEASE──► engine: delete the cached audio
```

### 1. Llega la solicitud

Una solicitud llega por la API (`POST /v1/transcriptions`) o como la orden `transcribe_media`, que lee el `subscriber`. Ambas pasan por el mismo código, de modo que el mismo cuerpo da el mismo resultado sea cual sea la vía por la que llegue.

El servicio comprueba la dirección del medio: debe ser HTTPS, no llevar usuario ni contraseña, no ser una dirección privada y, cuando `MEDIA_ALLOWED_HOSTS` no está vacía, tener un host de esa lista. Después, en una sola transacción de base de datos, guarda la solicitud con el estado `queued` y añade un trabajo `TRANSCRIPTION_PLAN` a la cola. Una dirección que no puede leerse termina la solicitud de inmediato como `rejected`.

Si ya existe una solicitud con el mismo `request.uuid`, no se guarda nada nuevo y se devuelve la solicitud existente. Esto es lo que hace que solicitar sea *idempotente*: un cliente que no está seguro de que su solicitud haya llegado puede enviarla otra vez sin riesgo. Un `request.uuid` cuya solicitud ya superó su retención tampoco se acepta de nuevo (véase el paso 5).

### 2. El plan

Una solicitud en cola espera su turno en la *tubería*: solo se trabaja a la vez en `WORKER_PIPELINE_REQUESTS` solicitudes (por defecto, las ranuras del motor más una reserva preparada de otras tantas), contando las que están en `awaiting_media`, `preparing`, `prepared` y `transcribing`. El límite se aplica a toda solicitud en cola, pedida por la API o por una orden, con su medio o sin él; las solicitudes pedidas por la API siguen yendo primero, y entra una solicitud cada vez que un worker toma un plan. Así los medios siguientes se piden y se preparan mientras las ranuras transcriben, sin pedir más direcciones de las que pueden leerse antes de que caduquen sus permisos. Véase [Ventanas y capacidad](page:concepts/windows-and-capacity).

Cuando llega su turno, una solicitud ordenada sin la dirección de su medio pasa a `awaiting_media` y se pide la dirección al solicitante con `media_requested`. Cuando la dirección llega con `provide_media`, la solicitud pasa directamente a `preparing`: ya está dentro de la tubería y nunca vuelve a quedar retenida.

Un worker toma el trabajo de plan y pasa la solicitud a `preparing`. Mientras el plan espera un carril del motor, su `stage` es `waiting_lane`; cuando el motor empieza a leer el medio, es `reading`. El worker pide al motor que *prepare* el medio. El motor:

1. comprueba de nuevo la dirección, esta vez resolviendo el host y siguiendo cada redirección;
2. hace que ffmpeg lea solo el audio y lo escriba en su caché como sonido mono a 16 kHz;
3. localiza las *regiones*, los intervalos en los que alguien habla;
4. identifica el idioma de cada región. Véase [Idiomas y regiones](page:concepts/languages-and-regions).

Con las regiones ya localizadas, el worker divide el habla en *ventanas*. Una ventana se cierra cuando añadir la región siguiente haría que abarcara más de `WINDOW_SECONDS` (600 segundos por defecto) del medio. Como el corte cae siempre entre dos regiones, ninguna palabra queda partida y cada ventana puede transcribirse por separado. Las regiones en un idioma que ningún modelo cubre quedan fuera de las ventanas.

En una sola transacción, el worker pasa la solicitud a `prepared`, guarda las ventanas, pone en cola un trabajo `TRANSCRIPTION_WINDOW` por ventana y escribe el evento `language_detected`.

Dos casos especiales terminan aquí:

- un medio sin habla no recibe ventanas; la solicitud pasa directamente a `assembling` y el ensamblado la completa sin segmentos;
- un medio en el que ninguno de sus idiomas tiene modelo se rechaza con `language_unsupported`.

### 3. Las ventanas

Los trabajos de ventana son independientes: se ejecutan en cualquier orden, en cualquier worker y varios a la vez. Un worker ejecuta a la vez tantos como ranuras tiene el motor. Para cada uno envía al motor las regiones de la ventana, cada una con su idioma, y guarda las palabras con sus tiempos que recibe de vuelta.

La primera ventana que empieza su llamada al motor pasa la solicitud a `transcribing` y escribe el evento `transcription_started`. Mientras la llamada de una ventana está en curso, la ventana está `RUNNING` y cuenta en `windows.running`. La última ventana que termina pasa la solicitud a `assembling` y pone en cola el trabajo `TRANSCRIPTION_ASSEMBLY` en la misma transacción.

El motor ejecuta un número limitado de tareas a la vez. Cuando todas sus *ranuras* están ocupadas responde `429`, y el trabajo vuelve a la cola durante el tiempo que el motor indicó, sin contar como intento fallido; mientras tanto la solicitud indica `waiting_for: engine_busy`. Véase [Ventanas y capacidad](page:concepts/windows-and-capacity).

El motor revisa las palabras de cada fragmento de habla en busca de un *bucle de repetición*: la misma palabra, o el mismo grupo de hasta cuatro palabras, escrito como mínimo `ENGINE_LOOP_REPEATS` veces seguidas (10 por defecto). Un modelo que decodifica de forma voraz a veces cae en uno y escribe una palabra cientos de veces. El motor vuelve entonces a decodificar el fragmento en dos partes, cortado donde empieza el bucle; si las partes salen limpias, se quedan sus palabras. Si el bucle vuelve, sus palabras se dejan fuera, se conservan las de antes y después, y el tramo se indica en `review`, con `reason: repetition`. La ventana se guarda con sus palabras y ese `review`; la solicitud no falla por ello.

### 4. El ensamblado

El trabajo de ensamblado une las palabras de todas las ventanas por orden de tiempo y forma los *segmentos*: bloques de como máximo `max_chars` caracteres y `max_seconds` segundos, cortados en los finales de frase, en las pausas de más de un segundo y en las comas, y que nunca mezclan dos idiomas. Cada segmento empieza 0.4 segundos antes de su primera palabra, porque los modelos tienden a marcar las palabras con un ligero retraso, y nunca se solapa con el siguiente.

En una sola transacción guarda el resultado con su huella, pasa la solicitud a `completed`, elimina las ventanas, olvida la dirección del medio, pone en cola un trabajo `MEDIA_RELEASE` y escribe el evento `transcription_completed`. El resultado y cada parte del evento llevan `review`: los tramos que el motor dejó fuera de cada ventana, por orden de tiempo, o una lista vacía. Un resultado demasiado grande para un solo evento se escribe como varios eventos, sus partes ordenadas; un resultado que no puede dividirse en eventos de `EVENT_MAX_BYTES` hace fallar la solicitud con `event_too_large`, una sola vez y sin reintentos.

### 5. Liberación y retención

El trabajo `MEDIA_RELEASE` indica al motor que elimine de su caché el audio del medio. Si esa llamada falla una y otra vez no se pierde nada: el motor elimina todo audio que no haya usado durante `ENGINE_CACHE_TTL_SECONDS` (seis horas por defecto).

El resultado se conserva durante `RESULT_RETENTION_HOURS` (168 horas por defecto) y la solicitud durante `RETENTION_REQUEST_DAYS` (30 días por defecto) desde que terminó. Un trabajo `RETENTION_CLEANUP` elimina lo que ha superado su plazo. Una solicitud eliminada así deja una *lápida* (su `uuid`, propietario, estado y hora de fin) durante `RETENTION_TOMBSTONE_DAYS` (365 días por defecto): una orden `transcribe_media` repetida con ese `request.uuid` no crea nada, y la API responde `409` con `request_uuid_expired`.

## Los estados de una solicitud

Cada estado significa una sola cosa. En la API se escriben en minúsculas.

| Estado | Significado | Siguiente |
|---|---|---|
| `queued` | Aceptada; espera su turno en la tubería | `awaiting_media`, `preparing` |
| `awaiting_media` | Llegó su turno y se pidió al solicitante la dirección de su medio con `media_requested` | `preparing` |
| `preparing` | El motor lee el medio y localiza el habla y sus idiomas | `prepared`, `assembling` (sin habla), `awaiting_media` (la dirección dada dejó de abrir el medio, solo órdenes) |
| `prepared` | El medio está dividido en ventanas; todavía no ha empezado ninguna | `transcribing` |
| `transcribing` | Al menos una ventana ha empezado; `windows.done`, `windows.running` y `windows.total` muestran el avance | `assembling` |
| `assembling` | Todas las ventanas están hechas; se están formando los segmentos | `completed` |
| `completed` | El resultado existe y puede leerse hasta que termine su retención | ninguno |
| `rejected` | Terminada por el lado del solicitante: una dirección que no puede leerse o que ya no abre el medio, un medio que no es aceptable, idiomas sin modelo; `failure` indica el motivo | ninguno |
| `failed` | Terminada por el lado del servicio: el motor, intentos agotados, un resultado que no cabe en los eventos; `failure` indica el motivo | ninguno |
| `canceled` | Se aplicó una cancelación mientras se trabajaba en la solicitud | ninguno |

Cualquier estado anterior a `completed` puede terminar también en `rejected`, `failed` o `canceled`. `failure.side` distingue los dos tipos de fallo: `requester` para `rejected`, `service` para `failed`.

Dentro de un estado, dos campos más indican qué está haciendo la solicitud:

| `stage` | Significado |
|---|---|
| `waiting_lane` | En `preparing`: el plan espera un carril del motor |
| `reading` | En `preparing`: el motor descarga el medio y localiza su habla y sus idiomas |
| `reading_again` | En `prepared` o `transcribing`: el motor perdió el medio y lo lee de nuevo |
| `retrying` | El último intento falló y se reintenta más tarde |

| `waiting_for` | La solicitud espera |
|---|---|
| `pipeline` | Su turno en la tubería (`WORKER_PIPELINE_REQUESTS`) |
| `requester` | La dirección de su medio |
| `engine_lane` | Un carril del motor para leer el medio |
| `engine_busy` | Al motor, que respondió que está lleno |
| `engine_outage` | Al motor, que no responde |
| `operator` | A un operador: el motor rechaza el token del servicio |
| `window_slot` | Una ranura del motor para una de sus ventanas |

Ambos son nulos cuando el estado ya lo dice todo o mientras se está haciendo algo por la solicitud.

Cada cambio de estado se escribe, con su hora según el reloj de la base de datos, en el `history` de la solicitud. Cuando el motivo importa, también se escribe, de un conjunto cerrado: `media_requested`, `media_provided`, `media_expired`, `canceled`, `canceled_before_arrival` o el código de fallo. Una sola pieza de código realiza todos los cambios, y cada cambio está condicionado al estado que espera, de modo que una cancelación y un trabajo tardío nunca pueden sobrescribirse entre sí.

## Los trabajos

| Trabajo | Se ejecuta | A la vez por worker | Qué hace |
|---|---|---|---|
| `TRANSCRIPTION_PLAN` | Una vez por solicitud | `WORKER_PLAN_CONCURRENCY` (2) | Prepara el medio en el motor y planifica las ventanas |
| `TRANSCRIPTION_WINDOW` | Una vez por ventana | Las ranuras del motor | Transcribe las regiones de una ventana |
| `TRANSCRIPTION_ASSEMBLY` | Una vez por solicitud | 2 | Forma los segmentos, guarda y publica el resultado |
| `MEDIA_RELEASE` | Una vez por medio preparado | 2 | Pide al motor que elimine el audio en caché |
| `RETENTION_CLEANUP` | Cada `RETENTION_INTERVAL_MS`, uno por tipo de registro | 1 | Elimina los registros que han superado su retención |

Los trabajos de una solicitud toman la prioridad de la solicitud: `high` va antes que `normal`, que va antes que `low`. Una solicitud pedida a través de la API va antes que cualquier solicitud que llegó como orden por el bus, sean cuales sean sus prioridades; lo que ya está en marcha no se detiene, el siguiente hueco libre es para ella.

## Cancelación

Una cancelación, mediante `DELETE /v1/transcriptions/{uuid}` o la orden `cancel_transcription`, pasa a `canceled` una solicitud en la que todavía se está trabajando. Sus trabajos aún no iniciados se omiten (`details.skippedReason: request_canceled`), se olvidan sus ventanas y la dirección de su medio, se cierran sus llamadas al motor, se libera el audio en caché y se escribe el evento `transcription_canceled`. Un trabajo de la solicitud que está en marcha la encuentra cancelada cuando intenta guardar, y lo que ha hecho se descarta.

Una solicitud que ya terminó (`completed`, `rejected`, `failed` o `canceled`) se deja como está, con su resultado, y no se publica nada; la API responde `202` con la solicitud tal como está. Quien quiera otra transcripción la pide de nuevo con un `request.uuid` nuevo.

Las órdenes pueden llegar en cualquier orden. Si la orden de cancelar llega antes que la orden de transcribir, el servicio guarda una solicitud cancelada (motivo `canceled_before_arrival` en el historial), de modo que la orden de transcribir no crea trabajo cuando llega. Una cancelación de una solicitud que ya superó su retención no hace nada.

## Fallos y reinicios

| Qué falla | Qué ocurre |
|---|---|
| Un worker muere | Sus trabajos siguen reservados hasta que caduca su *reserva* (cinco minutos con los ajustes predeterminados); entonces los toma otro worker, y la ejecución perdida cuenta como intento, así que un trabajo que tumba una y otra vez a su worker falla al llegar a `WORKER_MAX_ATTEMPTS`. Un resultado tardío del worker muerto se descarta: solo puede escribirlo el worker que tiene la reserva |
| Un trabajo no deja de esperar | Cada espera cuenta desde la primera; tras seis horas esperando el trabajo falla y dice qué esperaba |
| El motor no responde (conexión rechazada, `502`, `503`, `504`) | Los trabajos esperan sin gastar intentos mientras dure (`waiting_for: engine_outage`). Cuando un trabajo lleva esperando más de `ENGINE_UNAVAILABLE_GRACE_MS`, `notification_generated` (`engine_unavailable`) avisa a los operadores; pasadas las seis horas de esperas la solicitud falla con `engine_unavailable` |
| El motor rechaza el token del servicio (`401`, `403`) | Los trabajos esperan a un operador (`waiting_for: operator`) y vuelven a preguntar cada minuto sin gastar intentos; `notification_generated` (`engine_unauthorized`) avisa a los operadores. Las solicitudes no fallan por ello |
| El motor falla o tarda demasiado | El trabajo se reintenta más tarde, cada vez tras una espera más larga, y gasta un intento. Una llamada se cierra tras `ENGINE_TIMEOUT_MS` sin recibir un byte o tras `ENGINE_CALL_DEADLINE_MS` en total, y el motor deja de trabajar en ella |
| El motor perdió el audio de un medio | El medio se lee de nuevo (`stage: reading_again`) y después la ventana se transcribe; no se gasta ningún intento |
| El motor está lleno | Responde `429`; el trabajo espera el tiempo que el motor indicó y no se gasta ningún intento |
| El motor rechaza la llamada por no válida (`400`, o `422` que no puede reintentarse) | La solicitud termina de inmediato: `rejected` con el código del motor cuando se refiere al medio, si no `failed` con `engine_rejected` |
| El medio no puede leerse por ahora | El trabajo se reintenta más tarde |
| La dirección dada en una orden deja de abrir el medio | Se pide otra con `media_requested`: una solicitud en `preparing` vuelve a `awaiting_media`; una en `prepared` o `transcribing` conserva sus ventanas y espera la dirección |
| El medio no es aceptable (sin audio, acceso denegado, demasiado largo, host no permitido) | La solicitud se rechaza de inmediato con el `reason_code` correspondiente |
| Un trabajo agota sus intentos (`WORKER_MAX_ATTEMPTS`) | La solicitud falla con `engine_unavailable` o `retries_exhausted`, y el evento `notification_generated` avisa a los operadores |
| El resultado no cabe en eventos de `EVENT_MAX_BYTES` | La solicitud falla con `event_too_large`, una sola vez |
| Una orden no puede aplicarse | Se aplican las demás órdenes de su lote; la que falló se reintenta por separado. Si agota sus intentos, hace fallar su solicitud con `retries_exhausted` y `notification_generated` avisa a los operadores |
| El bus de mensajes está caído | Los eventos esperan en la bandeja de salida hasta que el `publisher` puede enviarlos; las órdenes esperan en el bus |
| Una orden se entrega dos veces | La bandeja de entrada y `request.uuid` hacen que la segunda vez no haga nada |
| Llega una cancelación mientras se ejecuta un trabajo | El trabajo encuentra el estado cambiado cuando intenta guardar y lo que ha hecho se descarta |

Un ejemplo medido: con doce transcripciones solicitadas y con el worker y el motor detenidos a la fuerza 1.5 segundos después, las doce se completaron tras el reinicio, cada una con exactamente un resultado y un `transcription_completed`, y ninguna ventana guardada se hizo dos veces. Se midió con las imágenes de la versión 1.0.0 y un modelo sin pesos, en una estación de trabajo con 32 núcleos.

## Eventos durante el recorrido

| Momento | Evento |
|---|---|
| Llegó su turno y falta la dirección de su medio | `media_requested` |
| El plan encontró los idiomas | `language_detected` |
| La primera ventana empezó su llamada al motor | `transcription_started` |
| El ensamblado guardó el resultado | `transcription_completed`, en una o varias partes |
| La solicitud se rechazó o falló | `transcription_failed` |
| Se aplicó una cancelación | `transcription_canceled` |
| Un trabajo en segundo plano terminó como fallido, o el motor necesita a un operador | `notification_generated` |

Los eventos se escriben en la bandeja de salida en la misma transacción que el cambio del que informan, de modo que un evento se publica si y solo si su cambio se guardó. [Eventos y órdenes](page:guides/events-and-orders) muestra cada mensaje.
