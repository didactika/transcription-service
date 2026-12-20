---
title: Despliegue y dimensionamiento
summary: Cuántos procesos de cada tipo ejecutar, cuántos núcleos y cuánta memoria necesita el motor, cómo se relacionan las cifras y las particularidades de Docker Compose, Kubernetes, las políticas de red y las actualizaciones.
order: 90
---

Esta guía está dirigida a quien ejecuta el servicio en producción. Explica lo que cuesta cada pieza, cómo dimensionar el motor, que es donde se concentra casi todo el coste, y qué configuran el archivo de Compose y los manifiestos de Kubernetes que se proporcionan.

## Qué ejecutar

| Pieza | Cantidad | Cuándo se necesita |
|---|---|---|
| `api` | Una o más. No guarda estado, así que puede ejecutarse cualquier número detrás de un balanceador de carga | Siempre |
| `worker` | Uno o más. Los workers comparten la cola y nunca hacen dos veces el mismo trabajo | Siempre |
| Motor | Uno en los manifiestos proporcionados | Siempre |
| `subscriber` | Uno | Las órdenes se envían por el bus de mensajes |
| `publisher` | Uno | `EVENTS_ENABLED=true` |
| Trabajo de migración | Se ejecuta una vez por versión y termina | En la instalación y en cada actualización |
| PostgreSQL | Una base de datos | Siempre |
| RabbitMQ | Un broker de mensajes | Se usan órdenes o eventos |

Los cuatro procesos del plano de control son la misma imagen arrancada con un punto de entrada distinto.

## Lo que cuesta cada pieza

El plano de control es ligero. En una medición con las imágenes de la versión 1.0.0 en una estación de trabajo con 32 núcleos, se pidieron a la vez 40 transcripciones de un medio de 192 segundos, con una API, un worker y un motor que ejecutaba un modelo sin pesos. Todas se completaron en 11.9 segundos, unas 650 horas de audio por hora de reloj. Tras la ejecución, la API usaba 88 MiB, el worker 130 MiB y el motor, sin modelo, 116 MiB.

La conclusión de esa medición es que la velocidad del servicio es la velocidad del modelo en los núcleos de los que dispone el motor. Dimensionar el servicio significa dimensionar el motor.

| Pieza | Recursos solicitados y límite en la base de Kubernetes |
|---|---|
| `api` | 0.1 núcleos y 192 Mi solicitados, límite de 512 Mi |
| `worker` | 0.1 núcleos y 256 Mi solicitados, límite de 768 Mi |
| `subscriber`, `publisher` | 0.05 núcleos y 128 Mi solicitados, límite de 256 Mi cada uno |
| Motor | 4 núcleos y 12 Gi solicitados, límite de 4 núcleos y 16 Gi |

## Dimensionar el motor

El motor planifica su trabajo a partir de tres cosas: los núcleos de su contenedor, la memoria de su contenedor y los modelos que carga. [Ventanas y capacidad](page:concepts/windows-and-capacity) explica el plan; esta sección lo aplica.

### Las fórmulas

```text
analysis threads = ENGINE_ANALYSIS_THREADS (2), the lanes together at most cores / 4
slots by cores   = (cores − analysis lanes × analysis threads) / (4 + 1)    (4 threads to plan with, 1 core for the download of each slot)
slots by memory  = (memory × ENGINE_MEMORY_SHARE − weights of all models − memory of each analysis lane − 64 MB per download)
                   / (memory per transcription + 64 MB)
slots            = the smaller of the two, at least 1
downloads        = slots
threads per slot = (cores − analysis lanes × analysis threads − downloads) / slots, at most 8
```

Todos los hilos que ejecuta el motor están en estas fórmulas: los de las ranuras, los de los carriles de análisis y uno por descarga, porque ffmpeg se ejecuta con `-threads 1`. Su suma nunca supera los núcleos del contenedor, salvo que `ENGINE_THREADS_PER_SLOT` se fije a mano: las descargas se suman entonces aparte. [Ventanas y capacidad](page:concepts/windows-and-capacity#el-plan-de-capacidad-del-motor) explica adónde va cada hilo.

Los pesos y la memoria por transcripción de cada modelo están en la [Referencia de modelos](page:reference/models). Con varios modelos, los pesos se suman y la memoria por transcripción es la del modelo que más necesita.

### Ejemplos resueltos con el modelo predeterminado

`cohere-transcribe-2.0-nano`: 2048 MB de pesos, 1280 MB por transcripción, 768 MB por carril de análisis, `ENGINE_MEMORY_SHARE` 0.9, un carril de análisis.

| Contenedor | Presupuesto | Hilos de análisis | Ranuras por núcleos | Ranuras por memoria | Ranuras × hilos | Descargas | Hilos del motor |
|---|---|---|---|---|---|---|---|
| 4 núcleos, 8 GiB | 7372 MB | 1 | 1 | 3 | 1 × 2 | 1 | 4 |
| 8 núcleos, 8 GiB | 7372 MB | 2 | 1 | 3 | 1 × 5 | 1 | 8 |
| 16 núcleos, 16 GiB | 14745 MB | 2 | 2 | 8 | 2 × 6 | 2 | 16 |
| 20 núcleos, 6 GiB (producción) | 5529 MB | 2 | 3 | 2 | 2 × 8 | 2 | 20 |
| 20 núcleos, 8 GiB | 7372 MB | 2 | 3 | 3 | 3 × 5 | 3 | 20 |
| 32 núcleos, 16 GiB | 14745 MB | 2 | 6 | 8 | 6 × 4 | 6 | 32 |

Con este modelo el límite suelen ser los núcleos; en el contenedor de producción de 20 núcleos y 6 GiB lo es la memoria, y los núcleos que habría usado una tercera ranura van a las dos ranuras que hay. Esa tercera ranura se midió: dejó el motor a 70 MiB de su límite ([Eficiencia del motor](page:studies/engine-efficiency)). Con modelos más pesados, o con varios modelos, el límite pasa a ser la memoria con más frecuencia: consulte `slots` y `thread_budget` en `GET /v1/operations/engine` después de cada cambio.

### Lo que midió el estudio

El estudio en el que se basa el modelo predeterminado lo ejecutó en una estación de trabajo con un procesador Intel Core i9-14900KF, en un contenedor limitado a 20 núcleos y 8 GB sin memoria de intercambio, sobre diez grabaciones reales de clases que suman 4.3 horas. La velocidad se expresa en horas de audio transcritas por hora de reloj, y la memoria es la memoria residente del proceso, muestreada cada 0.2 segundos.

| Transcripciones a la vez × hilos de cada una | Lote | Velocidad | Memoria máxima |
|---|---|---|---|
| 3 × 6 | 4, ordenados | 38.8 horas por hora | 5.0 GB |
| 3 × 6 | 8, ordenados | 46.1 horas por hora | 6.5 GB |

Otros dos resultados del estudio importan para el dimensionamiento. Proceden de otras ejecuciones, en el mismo contenedor, en las que cada transcripción recibía unos cinco minutos de audio:

- **A partir de cierto punto, más hilos para una transcripción no ayudan.** Una transcripción avanzó a 22.0 horas por hora con 4 hilos, a 31.8 con 8, a 20.5 con 12 y a 17.7 con 20. Los núcleos rinden más dedicados a más transcripciones a la vez que a más hilos para cada una.
- **Más transcripciones a la vez necesitan memoria, y demasiadas lo ralentizan todo.** En los 20 núcleos, 3 a la vez con 6 hilos dieron 38.6 horas por hora con 4.5 GB, 4 con 5 hilos dieron 38.9 con 5.9 GB, y 5 con 4 hilos dieron 26.1 con 6.5 GB.

El punto de trabajo del estudio es de 3 transcripciones a la vez con 6 hilos cada una y lotes de 4: los lotes de 8 se acercaban demasiado al límite de 8 GB. También señala que con tres transcripciones a la vez se observaron picos de 6.4 GB, por encima de los 5.0 GB muestreados. Los detalles están en [Lotes y paralelismo](page:studies/batching-and-parallelism).

### Reproducir el punto de trabajo del estudio

El plan predeterminado del motor parte de 4 hilos por ranura y lotes de 8, que no es el punto de trabajo del estudio. El estudio midió el modelo solo, sin descargas ni carril de análisis a su lado, así que sus 3 transcripciones de 6 hilos ocupan 18 de 20 núcleos y dejan muy pocos para lo demás: con 3 descargas y 2 hilos de análisis, el motor ejecuta 23 hilos para 20 núcleos. Para trabajar en ese punto con 6 hilos por ranura, en un contenedor de 20 núcleos y 8 GB, dé un núcleo a las descargas y otro al análisis:

```bash
ENGINE_SLOTS=3
ENGINE_THREADS_PER_SLOT=6
ENGINE_BATCH_SIZE=4
ENGINE_DOWNLOADS=1
ENGINE_ANALYSIS_THREADS=1
```

3 × 6 + 1 + 1 = 20 hilos para 20 núcleos. Una descarga cada vez basta mientras los medios tarden menos en leerse que las ventanas en transcribirse. Los valores fijados a mano se usan tal cual, salvo los hilos por ranura que no caben en los núcleos; el motor no rechaza ranuras que no caben en la memoria, pero su registro lo dice («more memory than the budget»). Déjelos en `0` salvo que haya medido su propia máquina. Este punto necesita 8 GB: en el contenedor de producción de 6 GiB, tres ranuras con lotes de 8 llegaron a 6074 MiB de 6144 MiB, y tres con lotes de 4 no fueron más rápidas que las dos ranuras que planifica el motor ([Eficiencia del motor](page:studies/engine-efficiency)).

### Núcleos que cuenta el motor

El motor lee el límite de procesador de su propio contenedor. Cuando el contenedor no tiene límite de procesador, cuenta todos los núcleos en los que se le permite ejecutarse, que en un nodo compartido son todos los núcleos del nodo.

> [!IMPORTANT]
> Dé al motor un límite de procesador, como hace la base de Kubernetes (4 núcleos), y consérvelo siempre que cambie sus recursos. Sin él, en un nodo compartido con otras cargas de trabajo, el motor planifica sus hilos para todos los núcleos del nodo y compite con ellas por esos núcleos.

### Disco

| Espacio | Tamaño | Notas |
|---|---|---|
| Pesos de los modelos (`MODEL_DIR`) | La base de Kubernetes reclama 20 Gi | Un volumen persistente, para que un reinicio no los descargue de nuevo |
| Caché de audio (`ENGINE_CACHE_DIR`) | Unos 115 MB por hora de medio en curso; 20 GB por defecto | Espacio temporal. En Compose es un sistema de archivos en memoria (tmpfs): lo que contiene se guarda en memoria, no en disco |

## Ajustar los workers al motor

No hay nada que ajustar: el worker lee las ranuras del motor y nunca le envía más llamadas que ranuras tiene. `WORKER_CONCURRENCY` vale `0` por defecto, que significa «tantas ventanas como ranuras tiene el motor»; defínala solo para usar menos. Pueden ejecutarse varios workers juntos: un trabajo nunca lo toman dos de ellos, y una respuesta de motor lleno solo hace esperar al trabajo.

Mantenga **una** réplica del motor por despliegue. El audio que prepara un plan se queda en la caché de la réplica que lo preparó, así que todas las ventanas de ese medio deben llegar a la misma réplica. Haga crecer el motor con más núcleos y memoria, no con más réplicas.

El motor planifica sus ranuras con las fórmulas anteriores: los núcleos que quedan tras los carriles de análisis y un núcleo por descarga, y la memoria que queda tras los modelos, acotan las ranuras, que después se reparten los núcleos sobrantes. Los núcleos son el límite de CPU de su contenedor, así que dele la misma petición y el mismo límite; con un límite mayor que la petición planifica para núcleos que el nodo puede no darle.

## Más rendimiento

| Para obtener | Haga lo siguiente |
|---|---|
| Más transcripciones por hora | Dé al motor más núcleos, y memoria para las ranuras adicionales; el worker lo sigue solo |
| Menos trabajo repetido tras una caída | Reduzca `WINDOW_SECONDS` |
| Primero las solicitudes urgentes | Envíelas con `priority: high` |
| Más tráfico en la API | Añada procesos `api` |

Los manifiestos proporcionados ejecutan un solo motor. Las fuentes del servicio no describen cómo ejecutar varios motores detrás de una misma dirección.

Para saber qué rinde su máquina con su modelo y sus medios, mídalo. El repositorio incluye un script que pide un número de transcripciones a la vez e imprime las horas de audio por hora de reloj:

```bash
BASE_URL=http://127.0.0.1:3000 TOKEN=svk_bench.… \
  MEDIA_URL=https://media.example.org/lesson.wav MEDIA_SECONDS=192 COUNT=40 \
  node tools/bench.mjs
```

## Particularidades de Docker Compose

| Tema | Qué hace el archivo |
|---|---|
| Memoria del motor | Limitada por `TRANSCRIPTION_ENGINE_MEMORY` (16g). El motor planifica a partir de este límite |
| Núcleos del motor | Sin límite: el motor cuenta todos los núcleos del host |
| Caché de audio | Un sistema de archivos en memoria en `/tmp`, con el tamaño de `TRANSCRIPTION_ENGINE_CACHE_SIZE` (20g) |
| Pesos | El volumen `models`, montado en `/models` |
| Eventos | RabbitMQ, el `subscriber` y el `publisher` arrancan solo con `--profile events`; defina además `EVENTS_ENABLED=true` |
| Puertos | Solo se publica la API, en `TRANSCRIPTION_PORT` (3000). El motor no publica ninguno |
| Endurecimiento | Sistema de archivos raíz de solo lectura, sin capacidades, sin privilegios nuevos |
| Valores de ejemplo | `WORKER_CONCURRENCY=4`, `EVENTS_ENABLED=false`, `PUBLIC_BASE_URL=http://localhost:3000` |

Para producción con Compose: defina contraseñas reales, ponga un proxy inverso con TLS delante de la API, asigne a `PUBLIC_BASE_URL` la dirección pública y defina `TRUST_PROXY=true`, y haga copias de seguridad del volumen `postgres-data`.

## Particularidades de Kubernetes

| Tema | Qué hace la base |
|---|---|
| API | 2 copias, que se actualizan de una en una sin perder capacidad; disponibilidad en `/health/ready`, actividad en `/health/live`; un presupuesto de interrupciones mantiene al menos una en marcha |
| Worker | 1 copia; 60 segundos para terminar al apagarse |
| Motor | 1 copia, que se sustituye deteniendo primero la anterior (`Recreate`); 120 segundos para terminar al apagarse; hasta 15 minutos para quedar listo la primera vez |
| Pesos | Una reclamación de volumen de 20 Gi, `ReadWriteOnce`, montada en `/models` |
| Caché de audio | Un `emptyDir` de 20 Gi como máximo en `/tmp` |
| Migraciones | Un trabajo, reintentado hasta 3 veces, que se elimina una hora después de terminar |
| Secretos | `transcription-service-env` (`DATABASE_URL`, `RABBITMQ_URL`), `transcription-service-keys` (`keys.json`), `transcription-service-engine` (`token`) |
| Configuración | Config maps `transcription-service-config` y `transcription-service-engine-config` |
| Endurecimiento | Usuario distinto de root, sistema de archivos raíz de solo lectura, sin capacidades, perfil seccomp predeterminado, sin token de cuenta de servicio |

Cambie los tamaños en su overlay: los `resources` del motor, el tamaño de la reclamación de volumen y de la caché, y el número de copias de la API y del worker.

## Políticas de red

La base aplica tres políticas. [Seguridad](page:concepts/security#red) explica los motivos.

| Política | Se aplica a | Permite la entrada |
|---|---|---|
| `transcription-service` | Los pods de la API | Puerto 3000, desde pods del mismo namespace y desde el namespace llamado `ingress` |
| `transcription-service-engine` | Los pods del motor | Puerto 8090, solo desde los pods de la API y del worker |
| `transcription-service-no-ingress` | Pods del worker, del `publisher` y del `subscriber` | Nada |

Si su controlador de ingress está en un namespace con otro nombre, cambie el selector de la primera política en su overlay. Las políticas solo limitan las conexiones entrantes; el motor sigue necesitando llegar a los hosts de los medios, y a Hugging Face la primera vez que arranca.

## Actualización

1. Lea el registro de cambios de la versión nueva.
2. Aplique las migraciones de la base de datos con la imagen de migración de la versión nueva, antes de que arranquen los procesos nuevos.
3. Despliegue el plano de control. El trabajo en curso se conserva: los trabajos permanecen en la cola de PostgreSQL y se toman de nuevo.
4. Despliegue el motor. Mientras se reinicia, las ventanas se reintentan más tarde; si el motor perdió el audio de una ventana, su medio se prepara de nuevo.

Al apagarse, el motor deja de aceptar solicitudes y termina las que están en curso, y un worker concede a los trabajos que tiene un breve plazo para terminar. Los trabajos que no terminaron siguen reservados y se toman de nuevo cuando caduca su reserva, a los cinco minutos con los ajustes predeterminados.

Una versión nueva del motor que fije otra revisión de un modelo la descarga al arrancar, así que cuente con ese tiempo y con el acceso a la red.
