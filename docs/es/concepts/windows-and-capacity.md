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

Preparar un medio va aparte de las ranuras, así que una descarga lenta nunca impide a una ranura transcribir. Tiene dos tipos de carril propios: `ENGINE_DOWNLOADS` (tantos como ranuras) medios que se leen a audio a la vez, que ocupa poca memoria, y `ENGINE_PREPARE_SLOTS` (1) medios que se analizan a la vez para encontrar su voz y sus idiomas, que ocupa la memoria que necesita el modelo que identifica los idiomas (`analysis_memory_mb` del catálogo, 768 MB con el modelo predeterminado), sea cual sea la duración del medio: el detector de voz lee el audio en trozos de cinco minutos. Un medio ya descargado espera su análisis en lugar de ser rechazado, así que el siguiente medio se descarga mientras otro se analiza y las ranuras transcriben. Cada carril tiene hilos propios, que el plan cuenta contra los núcleos: consulte el plan de capacidad del motor, más abajo.

Una descarga está acotada por la duración del medio (véanse los límites más abajo), y el motor deja de trabajar en un medio en cuanto el worker que llamó cuelga, por ejemplo cuando su llamada superó `ENGINE_CALL_DEADLINE_MS`: se detienen ffprobe y ffmpeg, se elimina el audio a medio escribir y se liberan ambos carriles. Ese trabajo se cuenta en `speech_engine_abandoned_total`, no como fallo.

El número de ranuras es el principal límite del servicio, porque cada tarea necesita núcleos de procesador y memoria:

- cada ranura usa un número de *hilos*, los núcleos de procesador con los que trabaja una transcripción al mismo tiempo;
- cada ranura necesita memoria propia mientras transcribe, además de la memoria que los pesos de los modelos ocupan una sola vez.

## Lotes

Dentro de una ventana, el motor no entrega las regiones al modelo una a una. Las agrupa en *lotes*: varias regiones que pasan juntas por el modelo, lo que es más rápido que una cada vez.

Antes de formar los lotes, el motor ordena las regiones de cada idioma por duración. Un lote es tan lento como su región más larga, porque las más cortas se rellenan con silencio hasta esa duración; juntar regiones de duración parecida evita ese desperdicio. En el [estudio sobre lotes](page:studies/batching-and-parallelism), la ordenación elevó la velocidad del mismo modelo con las mismas grabaciones de 22.3 a 31.8 horas de audio por hora, sin ningún cambio en el texto.

Los modelos Whisper funcionan de otro modo. Whisper siempre oye fragmentos de 30 segundos y rellena con silencio los más cortos, así que una región de 10 segundos cuesta lo mismo que un fragmento completo. Por eso el motor entrega a Whisper todas las regiones de un idioma a la vez, en el orden de la grabación; Whisper une las regiones vecinas en fragmentos de hasta 30 segundos y decodifica varios fragmentos juntos. Dentro de este motor, eso hizo a Whisper large-v3 turbo tres veces y media más rápido, según se mide en [Comprobación dentro del motor](page:studies/engine-validation).

## El plan de capacidad del motor

Al arrancar, el motor mide los núcleos de procesador y la memoria que su contenedor puede usar, y planifica a partir de ellos. Cada hilo que va a ejecutar se cuenta contra los núcleos, de modo que el contenedor nunca tiene más hilos listos para ejecutarse que núcleos donde ejecutarlos.

### Adónde van los hilos

Un medio pasa por tres carriles del motor, uno tras otro, y cada carril tiene hilos propios:

| Carril | Cuántos a la vez | Hilos de cada uno | Qué se ejecuta en él |
|---|---|---|---|
| Descarga | `ENGINE_DOWNLOADS`, tantos como ranuras por defecto | 1 | ffprobe y ffmpeg leen el audio del medio; ambos se ejecutan con `-threads 1`, que es todo lo que necesita leer audio |
| Análisis | `ENGINE_PREPARE_SLOTS` (1) | `ENGINE_ANALYSIS_THREADS` (2) | El detector de voz encuentra el habla con un hilo y después el modelo que identifica idiomas oye cada región con los hilos del carril |
| Ranura | Las ranuras | Los hilos por ranura | El modelo transcribe una ventana |

El plan mantiene la suma dentro de los núcleos, salvo que los hilos por ranura se fijen a mano:

```text
ranuras × hilos por ranura + carriles de análisis × hilos de análisis + descargas ≤ núcleos
```

Cada entorno de ejecución recibe exactamente los hilos que le da el plan: PyTorch (Cohere Transcribe, Rumble) los fija llamada a llamada, así que el mismo modelo transcribe con los hilos de una ranura e identifica idiomas con los de un carril de análisis; CTranslate2 (Whisper) mantiene un equipo de hilos por cada llamada que puede ejecutarse a la vez, uno por ranura, y uno por carril de análisis para el modelo que identifica idiomas; ONNX Runtime (Parakeet, Canary) comparte entre las ranuras un equipo con los hilos de una ranura, y el detector de voz usa un solo hilo. Las bibliotecas a las que el plan no da hilos (la aritmética de NumPy, los tokenizadores) usan un solo hilo.

Cuando el modelo que identifica idiomas es un modelo Whisper que también transcribe (`ENGINE_LANGUAGE_MODEL` igual a `ENGINE_MODEL` o a un modelo de `ENGINE_LANGUAGE_ROUTES`), CTranslate2 no puede cambiar sus hilos de una llamada a otra: el carril de análisis lo ejecuta entonces con los hilos de una ranura, y el plan lo cuenta así.

### Los pasos del plan

| Valor | Cómo se planifica |
|---|---|
| Presupuesto de memoria | Memoria del contenedor × `ENGINE_MEMORY_SHARE` (0.9 por defecto) |
| Hilos de análisis | `ENGINE_ANALYSIS_THREADS` (2), con los carriles de análisis juntos como máximo en una cuarta parte de los núcleos y al menos 1 hilo cada uno: 1 en un contenedor de menos de 8 núcleos |
| Hilos con los que se planifican las ranuras | 4, o el número de núcleos cuando hay menos |
| Ranuras por núcleos | (Núcleos − carriles de análisis × hilos de análisis) dividido entre los hilos con los que se planifica más 1, el núcleo de la descarga que aporta cada ranura |
| Ranuras por memoria | (Presupuesto − memoria de los pesos de todos los modelos elegidos − la memoria de cada carril de análisis − 64 MB por descarga) dividido entre la memoria que necesita una transcripción en su pico |
| Ranuras | La menor de las dos, y al menos 1 |
| Descargas | Tantas como ranuras |
| Hilos por ranura | (Núcleos − carriles de análisis × hilos de análisis − descargas) dividido entre las ranuras, como máximo 8: las ranuras reciben los núcleos que dejan los demás carriles |
| Tamaño del lote | El doble de los hilos con los que se planifica, como máximo 16; 8 con 4 hilos. No crece con los hilos que las ranuras reciben después, para que más hilos nunca ocupen más memoria |

Como máximo 8 hilos por ranura porque una transcripción no es más rápida con más: en el [estudio sobre lotes y paralelismo](page:studies/batching-and-parallelism), Cohere Transcribe alcanzó 31.8 horas de audio por hora con 8 hilos y 20.5 con 12.

Las cifras de memoria de cada modelo vienen del catálogo: consulte la [Referencia de modelos](page:reference/models).

### Ejemplo práctico: el contenedor de producción

El modelo predeterminado (`cohere-transcribe-2.0-nano`: 2048 MB de pesos, 1280 MB por transcripción, 768 MB por carril de análisis; también identifica los idiomas) en un contenedor limitado a 20 núcleos y 6 GiB:

```text
presupuesto          = 6 GiB × 0.9                                 = 5529 MB
hilos para planificar = 4
análisis             = 1 carril × 2 hilos                          = 2 hilos
ranuras por núcleos  = (20 − 2) / (4 + 1)                          = 3
ranuras por memoria  = (5529 − 2048 − 768) / (1280 + 64)          = 2
ranuras              = la menor de 3 y 2                           = 2
descargas            = tantas como ranuras                         = 2
hilos por ranura     = (20 − 2 − 2) / 2                            = 8
tamaño del lote      = 4 × 2                                       = 8
hilos                = 2 × 8 + 1 × 2 + 2 × 1                       = 20 de 20 núcleos
```

Aquí la memoria decide las ranuras: una tercera ranura no cabría en los 6 GiB. Los núcleos que deja van a las dos ranuras, 8 hilos cada una, el punto en el que una transcripción es más rápida. La primera línea del registro del motor dice lo mismo:

```text
[engine] 20 cores, 6.0 GiB: 2 slots x 8 threads, batches of 8; 1 preparing x 2 threads, 2 downloads x 1 thread; 20 threads for 20 cores; 5504 MiB planned of a budget of 5529 MiB
```

Antes de que el plan contara cada hilo, las descargas y el carril de análisis quedaban fuera de él, y ffmpeg y las bibliotecas sin hilos propios tomaban un hilo por núcleo del host, que puede tener más núcleos que el contenedor.

### Ejemplo práctico: un contenedor mayor

El mismo modelo en un contenedor con 16 núcleos y 30 GiB:

```text
presupuesto          = 30 GiB × 0.9                           = 27648 MB
ranuras por núcleos  = (16 − 2) / (4 + 1)                     = 2
ranuras por memoria  = (27648 − 2048 − 768) / (1280 + 64)    = 18
ranuras              = la menor de 2 y 18                     = 2
hilos por ranura     = (16 − 2 − 2) / 2                       = 6
hilos                = 2 × 6 + 2 + 2                          = 16 de 16 núcleos
```

`GET /v1/operations/engine` muestra el plan en uso, con `thread_budget`, los hilos de cada carril y su total frente a los núcleos:

```json
{
  "device": "cpu",
  "cores": 20,
  "slots": 2,
  "slots_free": 1,
  "prepare_slots": 1,
  "prepare_slots_free": 1,
  "downloads": 2,
  "downloads_free": 1,
  "threads_per_slot": 8,
  "analysis_threads": 2,
  "thread_budget": { "slots": 16, "analysis": 2, "downloads": 2, "total": 20, "cores": 20 },
  "batch_size": 8,
  "memory_budget_bytes": 5153960755,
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

Estas variables del motor sustituyen los valores planificados. `0`, el valor predeterminado de las cuatro primeras, significa «planificarlo».

| Variable | Sustituye |
|---|---|
| `ENGINE_SLOTS` | El número de ranuras |
| `ENGINE_THREADS_PER_SLOT` | Los hilos de cada ranura, recortados a los núcleos que dejan los carriles de análisis cuando no caben |
| `ENGINE_BATCH_SIZE` | Las regiones por lote |
| `ENGINE_DOWNLOADS` | Las descargas a la vez |
| `ENGINE_ANALYSIS_THREADS` | Los hilos de cada carril de análisis (2) |

Un valor fijado a mano se usa tal cual: el motor no comprueba que quepa en la memoria. Los hilos por ranura son la excepción: cuando las ranuras y los carriles de análisis dejan menos núcleos de los que pide `ENGINE_THREADS_PER_SLOT`, el motor los recorta y lo indica en su registro. Las descargas no cuentan ahí: casi todo su tiempo esperan a la red, y comparten los núcleos de las ranuras. Cuando las ranuras y los carriles de análisis necesitan más hilos que núcleos incluso con un hilo por ranura, el registro también lo indica. [Despliegue y dimensionamiento](page:guides/deployment-and-sizing) explica cuándo fijarlos y da los valores que midió el estudio.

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
