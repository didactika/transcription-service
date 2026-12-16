---
title: Ventanas y capacidad
summary: Cómo se divide un medio en ventanas, cómo decide el motor cuánto trabajo acepta a la vez, qué ocurre cuando está lleno y cómo ajustar los workers a él.
order: 30
---

Dos cosas determinan la rapidez con que trabaja el servicio: cómo se divide el trabajo y cuánto de ese trabajo ejecuta el motor al mismo tiempo. Esta página explica ambas y los ajustes que las controlan.

## Ventanas

Una *ventana* es una porción del habla de un medio que se transcribe como un solo trabajo. El plan divide las regiones de habla en ventanas de unos `WINDOW_SECONDS` (600 segundos, diez minutos, por defecto).

| Propiedad | Por qué importa |
|---|---|
| Una ventana se cierra entre dos regiones, nunca dentro de una | Ninguna palabra queda cortada por la mitad |
| Cada ventana es independiente | Las ventanas se ejecutan en cualquier orden, en cualquier worker y varias a la vez |
| Cada ventana se guarda por separado | Una caída repite solo las ventanas que estaban en ejecución |
| Una ventana enumera sus regiones con sus idiomas | El motor no necesita nada más para transcribirla |

Una ventana más corta da más trabajos y más pequeños: se repite menos trabajo tras una caída, a costa de más llamadas al motor. Una ventana más larga hace lo contrario. `WINDOW_SECONDS` admite valores de 30 a 3600.

El avance de una solicitud se cuenta en ventanas: `windows.done` de `windows.total`.

## Ranuras

El motor no acepta todas las llamadas que recibe. Tiene un número fijo de *ranuras*; una ranura es el derecho a transcribir una ventana. Una llamada que encuentra una ranura libre la ocupa y la devuelve al terminar.

Preparar un medio va aparte de las ranuras, así que una descarga lenta nunca impide a una ranura transcribir. Tiene dos tipos de carril propios: `ENGINE_DOWNLOADS` (tantos como ranuras) medios que se leen a audio a la vez, que ocupa poca memoria, y `ENGINE_PREPARE_SLOTS` (1) medios que se analizan a la vez para encontrar su voz y sus idiomas, que ocupa la memoria de una ranura. Un medio ya descargado espera su análisis en lugar de ser rechazado, así que el siguiente medio se descarga mientras otro se analiza y las ranuras transcriben.

Una descarga está acotada por la duración del medio (véanse los límites más abajo), y el motor deja de trabajar en un medio en cuanto el worker que llamó cuelga, por ejemplo cuando su llamada superó `ENGINE_CALL_DEADLINE_MS`: se detienen ffprobe y ffmpeg, se elimina el audio a medio escribir y se liberan ambos carriles. Ese trabajo se cuenta en `speech_engine_abandoned_total`, no como fallo.

El número de ranuras es el principal límite del servicio, porque cada tarea necesita núcleos de procesador y memoria:

- cada ranura usa un número de *hilos*, los núcleos de procesador con los que trabaja una transcripción al mismo tiempo;
- cada ranura necesita memoria propia mientras transcribe, además de la memoria que los pesos de los modelos ocupan una sola vez.

## Lotes

Dentro de una ventana, el motor no entrega las regiones al modelo una a una. Las agrupa en *lotes*: varias regiones que pasan juntas por el modelo, lo que es más rápido que una cada vez.

Antes de formar los lotes, el motor ordena las regiones de cada idioma por duración. Un lote es tan lento como su región más larga, porque las más cortas se rellenan con silencio hasta esa duración; juntar regiones de duración parecida evita ese desperdicio. En el [estudio sobre lotes](page:studies/batching-and-parallelism), la ordenación elevó la velocidad del mismo modelo con las mismas grabaciones de 22.3 a 31.8 horas de audio por hora, sin ningún cambio en el texto.

Los modelos Whisper funcionan de otro modo. Whisper siempre oye fragmentos de 30 segundos y rellena con silencio los más cortos, así que una región de 10 segundos cuesta lo mismo que un fragmento completo. Por eso el motor entrega a Whisper todas las regiones de un idioma a la vez, en el orden de la grabación; Whisper une las regiones vecinas en fragmentos de hasta 30 segundos y decodifica varios fragmentos juntos. Dentro de este motor, eso hizo a Whisper large-v3 turbo tres veces y media más rápido, según se mide en [Comprobación dentro del motor](page:studies/engine-validation).

## El plan de capacidad del motor

Al arrancar, el motor mide los núcleos de procesador y la memoria que su contenedor puede usar, y planifica a partir de ellos:

| Valor | Cómo se planifica |
|---|---|
| Presupuesto de memoria | Memoria del contenedor × `ENGINE_MEMORY_SHARE` (0.8 por defecto) |
| Hilos por ranura | 4, o el número de núcleos cuando hay menos de 4 |
| Ranuras por núcleos | Núcleos divididos entre los hilos por ranura |
| Ranuras por memoria | (Presupuesto − memoria de los pesos de todos los modelos elegidos − una transcripción por carril de análisis − 128 MB por descarga) dividido entre la memoria que necesita una transcripción |
| Ranuras | El menor de los dos valores, y como mínimo 1 |
| Tamaño de lote | El doble de los hilos por ranura, como máximo 16; 8 con 4 hilos |

Las cifras de memoria de cada modelo proceden del catálogo: véase [Referencia de modelos](page:reference/models).

Un ejemplo con el modelo predeterminado (`cohere-transcribe-2.0-nano`: 2048 MB de pesos, 768 MB por transcripción) en un contenedor con 16 núcleos y 30 GiB:

```text
budget           = 30 GiB × 0.8                 = 24 GiB (24576 MB)
threads per slot = 4
slots by cores   = 16 / 4                       = 4
slots by memory  = (24576 − 2048 − 768 − 256) / 768 = 27
slots            = the smaller of 4 and 27      = 4
batch size       = 4 × 2                        = 8
```

`GET /v1/operations/engine` muestra el plan en uso:

```json
{
  "device": "cpu",
  "cores": 16,
  "slots": 4,
  "slots_free": 3,
  "prepare_slots": 1,
  "prepare_slots_free": 1,
  "downloads": 2,
  "downloads_free": 1,
  "threads_per_slot": 4,
  "batch_size": 8,
  "memory_budget_bytes": 25769803776,
  "media_prepared": 2,
  "model": "cohere-transcribe-2.0-nano",
  "language_model": "cohere-transcribe-2.0-nano",
  "language_routes": { "ru": "whisper-large-v3-turbo" },
  "models": [
    { "name": "cohere-transcribe-2.0-nano", "languages": ["ar", "de", "el", "en", "es", "fr", "it", "ja", "ko", "nl", "pl", "pt", "vi", "zh"] },
    { "name": "whisper-large-v3-turbo", "languages": ["ru"] }
  ]
}
```

### Fijar el plan a mano

Tres variables del motor sustituyen los valores planificados. `0`, el valor predeterminado, significa «planificarlo».

| Variable | Sustituye |
|---|---|
| `ENGINE_SLOTS` | El número de ranuras |
| `ENGINE_THREADS_PER_SLOT` | Los hilos de cada ranura |
| `ENGINE_BATCH_SIZE` | Las regiones por lote |

Un valor fijado a mano se usa tal cual: el motor no comprueba que quepa en la memoria. [Despliegue y dimensionamiento](page:guides/deployment-and-sizing) explica cuándo fijarlos y da los valores que midió el estudio.

## Cuando el motor está lleno

Una llamada que no encuentra ninguna ranura libre no se pone en cola dentro del motor. El motor responde de inmediato con `429` y la cabecera `Retry-After`, que indica en cuántos segundos reintentar (2 segundos).

El worker devuelve entonces el trabajo a la cola durante ese tiempo más un añadido aleatorio de hasta la mitad de él, para que los trabajos en espera no vuelvan todos en el mismo instante. Esta espera no cuenta como intento: un trabajo puede esperar una ranura libre tantas veces como haga falta, y solo un trabajo que sigue esperando tras las seis horas que el worker permite a cualquier espera hace fallar su solicitud con `engine_unavailable`. Mientras tanto la solicitud indica `waiting_for: engine_busy`.

Como el motor rechaza en lugar de poner en cola, su uso de memoria tiene un techo. Esto es lo que impide que se quede sin memoria cuando llegan muchas solicitudes juntas.

> [!NOTE]
> Este `429` viaja entre el worker y el motor, dentro del servicio. Un solicitante nunca lo ve. El `429` que un solicitante puede ver es `rate_limited`, el límite de peticiones por minuto de la API.

## Workers y ranuras

El worker lee las ranuras del motor en `/engine/v1/capacity` al arrancar y cada `ENGINE_CAPACITY_REFRESH_MS` (un minuto), y nunca envía al motor más llamadas a la vez que ranuras tiene. Toma tantas ventanas a la vez como ranuras tiene el motor, o `WORKER_CONCURRENCY` si está definida y es menor, y hasta `WORKER_PLAN_CONCURRENCY` planes, nunca más que las descargas del motor. Un plan o una ventana que encuentra su carril ocupado espera dentro del worker a que se libere, sin llamar al motor.

El worker además mantiene el motor alimentado sin adelantarse demasiado. Guarda una *reserva preparada*: tantas solicitudes como ranuras tiene el motor (`WORKER_PREPARED_RESERVE`, `0` por defecto, que sigue a las ranuras cuando cambian) a las que se ha pedido su medio, que se están preparando o que están preparadas y esperan una ranura. Así una ranura que se libera siempre encuentra un medio listo, y no se preparan más medios, ni se abren más permisos de lectura, que esos. Una solicitud en cola entra en la tubería solo mientras la reserva tenga sitio (solicitudes en `awaiting_media`, `preparing` y `prepared`, más los planes ya tomados que todavía no han empezado) y mientras haya en la tubería menos solicitudes que `WORKER_PIPELINE_REQUESTS` (por defecto, las ranuras más la reserva: las de la reserva y las que están en `transcribing`). El límite se aplica a toda solicitud en cola, pedida por la API o por una orden, con su medio o sin él; las solicitudes pedidas por la API siguen yendo primero, y entra una solicitud cada vez que se toma un plan. Una solicitud cuyo medio ya se dio está dentro y nunca queda retenida. Mientras espera su turno, una solicitud indica `waiting_for: pipeline`. Así los siguientes medios se piden y se preparan mientras las ranuras transcriben, y no se piden más direcciones, ni se prepara más audio, de lo que puede usarse antes de que caduquen sus permisos.

Así que no hay que ajustar nada a mano: dé al motor más núcleos y memoria y el worker lo sigue en su siguiente lectura. El motor calcula sus ranuras a partir de los núcleos y la memoria de su contenedor (véase [Despliegue y dimensionado](../guides/deployment-and-sizing.md)).

Cuando varios workers comparten un motor, cada uno envía hasta todas las ranuras y el motor rechaza lo que no cabe. Esa respuesta no es un fallo: el trabajo espera sin gastar un intento, la fila de la llamada en `engine_call` vuelve a quedar como estaba antes de la llamada y el worker registra en el log cuántas hubo, una vez por minuto.

### Cómo se reparten las ranuras entre solicitudes

Las ventanas de una solicitud no ocupan todas las ranuras mientras las demás esperan. Con S ranuras y N solicitudes con ventanas en marcha o pendientes, cada solicitud ejecuta como mucho S / N ventanas a la vez, redondeando hacia abajo, y las S mod N primeras solicitudes en el orden de la cola (la API antes que el bus, después por prioridad y después por antigüedad) una más. Una solicitud sola ocupa todas las ranuras; con tantas solicitudes como ranuras, o más, se ejecuta una ventana de cada una, las primeras en ese orden, y la siguiente empieza en cuanto una de ellas no tiene ventanas pendientes. Como el orden de la cola decide quién recibe las ranuras de más, una solicitud urgente termina antes. El reparto se decide dentro de la toma de trabajo, así que se cumple aunque haya varios workers. `WORKER_WINDOWS_PER_REQUEST` sustituye el reparto equitativo por un máximo fijo de ventanas por solicitud.

Con 4 ranuras, por defecto:

| Vídeos con ventanas | Ventanas de cada uno a la vez | Reserva preparada | Solicitudes en la tubería como máximo |
|---|---|---|---|
| 1 | 4 | 4 | 8 |
| 2 | 2 y 2 | 4 | 8 |
| 3 | 2, 1 y 1 (las 2 para el primero por prioridad) | 4 | 8 |
| 4 | 1 cada uno | 4 | 8 |
| 10 | 1 para cada uno de los 4 primeros por prioridad; los otros 6 esperan una ranura, en ese orden | 4 | 8 |

Con 10 vídeos en cola, 4 se transcriben y a otros 4 se les pide el medio, se preparan o están listos; los 2 restantes siguen en `queued` con `waiting_for: pipeline`. `GET /v1/operations/engine` muestra los límites en uso y las solicitudes en cada paso, en `scheduling`.

## Límites de un medio

| Variable del motor | Valor predeterminado | Límite |
|---|---|---|
| `MAX_MEDIA_SECONDS` | `43200` (12 horas) | Medio más largo; uno más largo se rechaza con `media_too_long` |
| `MEDIA_TIMEOUT_SECONDS` | `3600` (1 hora) | Tiempo máximo para leer el audio de un medio |
| `MEDIA_TIMEOUT_PER_SECOND` | `0.25` | Segundos que puede durar la descarga por cada segundo de medio, una vez que ffprobe conoce su duración; la descarga se corta en `MEDIA_TIMEOUT_PER_SECOND` × duración + `MEDIA_TIMEOUT_MARGIN_SECONDS`, nunca más tarde que `MEDIA_TIMEOUT_SECONDS` |
| `MEDIA_TIMEOUT_MARGIN_SECONDS` | `120` | Segundos que se suman al tiempo proporcional de descarga; si no se conoce la duración del medio, solo se aplica `MEDIA_TIMEOUT_SECONDS` |
| `ENGINE_CACHE_TTL_SECONDS` | `21600` (6 horas) | El audio que no se usa durante este tiempo se elimina de la caché |

El audio guardado en la caché ocupa unos 115 MB por hora de medio. La caché debe ser lo bastante grande para los medios con los que se trabaja al mismo tiempo.
