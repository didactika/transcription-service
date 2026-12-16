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

El servicio comprueba la dirección del medio: debe ser HTTPS, no llevar usuario ni contraseña, no ser una dirección privada y, cuando `MEDIA_ALLOWED_HOSTS` no está vacía, tener un host de esa lista. Después, en una sola transacción de base de datos, guarda la solicitud con el estado `queued` y añade un trabajo `TRANSCRIPTION_PLAN` a la cola.

Si ya existe una solicitud con el mismo `request.uuid`, no se guarda nada nuevo y se devuelve la solicitud existente. Esto es lo que hace que solicitar sea *idempotente*: un cliente que no está seguro de que su solicitud haya llegado puede enviarla otra vez sin riesgo.

### 2. El plan

Un worker toma el trabajo de plan y pasa la solicitud a `planning`. Pide al motor que *prepare* el medio. El motor:

1. comprueba de nuevo la dirección, esta vez resolviendo el host y siguiendo cada redirección;
2. hace que ffmpeg lea solo el audio y lo escriba en su caché como sonido mono a 16 kHz;
3. localiza las *regiones*, los intervalos en los que alguien habla;
4. identifica el idioma de cada región. Véase [Idiomas y regiones](page:concepts/languages-and-regions).

Con las regiones ya localizadas, el worker divide el habla en *ventanas*. Una ventana se cierra cuando añadir la región siguiente haría que abarcara más de `WINDOW_SECONDS` (600 segundos por defecto) del medio. Como el corte cae siempre entre dos regiones, ninguna palabra queda partida y cada ventana puede transcribirse por separado. Las regiones en un idioma que ningún modelo cubre quedan fuera de las ventanas.

En una sola transacción, el worker pasa la solicitud a `transcribing`, guarda las ventanas, pone en cola un trabajo `TRANSCRIPTION_WINDOW` por ventana y escribe el evento `language_detected`.

Dos casos especiales terminan aquí:

- un medio sin habla no recibe ventanas; el ensamblado se pone en cola de inmediato y completa la solicitud sin segmentos;
- un medio en el que ninguno de sus idiomas tiene modelo falla con `language_unsupported`.

### 3. Las ventanas

Los trabajos de ventana son independientes: se ejecutan en cualquier orden, en cualquier worker y varios a la vez. Un worker ejecuta a la vez tantos como ranuras tiene el motor. Para cada uno envía al motor las regiones de la ventana, cada una con su idioma, y guarda las palabras con sus tiempos que recibe de vuelta.

La primera ventana que empieza escribe el evento `transcription_started`. La última ventana que termina pone en cola el trabajo `TRANSCRIPTION_ASSEMBLY`.

El motor ejecuta un número limitado de tareas a la vez. Cuando todas sus *ranuras* están ocupadas responde `429`, y el trabajo vuelve a la cola durante el tiempo que el motor indicó, sin contar como intento fallido. Véase [Ventanas y capacidad](page:concepts/windows-and-capacity).

### 4. El ensamblado

El trabajo de ensamblado pasa la solicitud a `assembling`, une las palabras de todas las ventanas por orden de tiempo y forma los *segmentos*: bloques de como máximo `max_chars` caracteres y `max_seconds` segundos, cortados en los finales de frase, en las pausas de más de un segundo y en las comas, y que nunca mezclan dos idiomas. Cada segmento empieza 0.4 segundos antes de su primera palabra, porque los modelos tienden a marcar las palabras con un ligero retraso, y nunca se solapa con el siguiente.

En una sola transacción guarda el resultado con su huella, pasa la solicitud a `completed`, elimina las ventanas, olvida la dirección del medio, pone en cola un trabajo `MEDIA_RELEASE` y escribe el evento `transcription_completed`. Un resultado demasiado grande para un solo evento se escribe como varios eventos, sus partes ordenadas.

### 5. Liberación y retención

El trabajo `MEDIA_RELEASE` indica al motor que elimine de su caché el audio del medio. Si esa llamada falla una y otra vez no se pierde nada: el motor elimina todo audio que no haya usado durante `ENGINE_CACHE_TTL_SECONDS` (seis horas por defecto).

El resultado se conserva durante `RESULT_RETENTION_HOURS` (168 horas por defecto) y la solicitud durante `RETENTION_REQUEST_DAYS` (30 días por defecto) desde que terminó. Un trabajo `RETENTION_CLEANUP` elimina lo que ha superado su plazo.

## Los estados de una solicitud

| Estado | Significado | Siguiente |
|---|---|---|
| `queued` | Guardada; su plan espera a un worker | `planning`, `canceled` |
| `planning` | El motor lee el audio y localiza el habla y sus idiomas | `transcribing`, `failed`, `canceled` |
| `transcribing` | Sus ventanas se están transcribiendo; `windows.done` de `windows.total` muestra el avance | `assembling`, `failed`, `canceled` |
| `assembling` | Se están formando los segmentos | `completed`, `failed`, `canceled` |
| `completed` | El resultado existe y puede leerse hasta que termine su retención | `canceled` (que borra el resultado) |
| `failed` | La solicitud no pudo completarse; `failure` indica el motivo | `canceled` |
| `canceled` | Se aplicó una cancelación; no queda nada del trabajo | ninguno |

Cada cambio de estado se escribe, con su hora según el reloj de la base de datos, en el `history` de la solicitud. Una sola pieza de código realiza todos los cambios, y cada cambio está condicionado al estado que espera, de modo que una cancelación y un trabajo tardío nunca pueden sobrescribirse entre sí.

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

Una cancelación, mediante `DELETE /v1/transcriptions/{uuid}` o la orden `cancel_transcription`, pasa la solicitud a `canceled` desde cualquier otro estado. Se eliminan las ventanas, se pone en cola la liberación del audio, se borra cualquier resultado guardado y se escribe el evento `transcription_canceled`. Los trabajos de la solicitud que siguen en la cola la encuentran cancelada y no hacen nada.

Las órdenes pueden llegar en cualquier orden. Si la orden de cancelar llega antes que la orden de transcribir, el servicio guarda una solicitud cancelada, de modo que la orden de transcribir no crea trabajo cuando llega.

## Fallos y reinicios

| Qué falla | Qué ocurre |
|---|---|
| Un worker muere | Sus trabajos siguen reservados hasta que caduca su *reserva* (cinco minutos con los ajustes predeterminados); entonces los toma otro worker, y la ejecución perdida cuenta como intento, así que un trabajo que tumba una y otra vez a su worker falla al llegar a `WORKER_MAX_ATTEMPTS`. Un resultado tardío del worker muerto se descarta: solo puede escribirlo el worker que tiene la reserva |
| Un trabajo no deja de esperar | Cada espera cuenta desde la primera; tras seis horas esperando el trabajo falla y dice qué esperaba |
| El motor muere o se reinicia | Las llamadas fallan y los trabajos se reintentan más tarde, cada vez tras una espera más larga. Si el motor perdió el audio de una ventana, el medio se prepara de nuevo y después la ventana se transcribe |
| El motor está lleno | Responde `429`; el trabajo espera el tiempo que el motor indicó y no se gasta ningún intento |
| El medio no puede leerse por ahora | El trabajo se reintenta más tarde |
| El medio no es aceptable (sin audio, acceso denegado, demasiado largo, host no permitido) | La solicitud falla de inmediato con el `reason_code` correspondiente |
| Un trabajo agota sus intentos (`WORKER_MAX_ATTEMPTS`) | La solicitud falla con `engine_unavailable` o `retries_exhausted`, y el evento `notification_generated` avisa a los operadores |
| El bus de mensajes está caído | Los eventos esperan en la bandeja de salida hasta que el `publisher` puede enviarlos; las órdenes esperan en el bus |
| Una orden se entrega dos veces | La bandeja de entrada y `request.uuid` hacen que la segunda vez no haga nada |
| Llega una cancelación mientras se ejecuta un trabajo | El trabajo encuentra el estado cambiado cuando intenta guardar y lo que ha hecho se descarta |

Un ejemplo medido: con doce transcripciones solicitadas y con el worker y el motor detenidos a la fuerza 1.5 segundos después, las doce se completaron tras el reinicio, cada una con exactamente un resultado y un `transcription_completed`, y ninguna ventana guardada se hizo dos veces. Se midió con las imágenes de la versión 1.0.0 y un modelo sin pesos, en una estación de trabajo con 32 núcleos.

## Eventos durante el recorrido

| Momento | Evento |
|---|---|
| El plan encontró los idiomas | `language_detected` |
| Empezó la primera ventana | `transcription_started` |
| El ensamblado guardó el resultado | `transcription_completed`, en una o varias partes |
| La solicitud falló | `transcription_failed` |
| Se aplicó una cancelación | `transcription_canceled` |
| Un trabajo en segundo plano terminó como fallido | `notification_generated` |

Los eventos se escriben en la bandeja de salida en la misma transacción que el cambio del que informan, de modo que un evento se publica si y solo si su cambio se guardó. [Eventos y órdenes](page:guides/events-and-orders) muestra cada mensaje.
