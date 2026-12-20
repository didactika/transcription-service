---
title: Configuración recomendada
summary: La configuración que el servicio usa por defecto, por qué la respaldan las cifras medidas, lo que cuesta en memoria y en tiempo de máquina y qué valor de ENGINE_MODEL corresponde a cada modelo del estudio.
order: 60
---

Esta página cierra la sección. Describe la configuración que el servicio usa por defecto, las cifras que la respaldan, lo que cuesta y cómo aparece en el servicio cada modelo del estudio.

Todas las cifras se midieron como describe la [Visión general del estudio](page:studies/overview): una estación de trabajo con un procesador Intel Core i9-14900KF y sin tarjeta gráfica, y el modelo en un contenedor de 20 núcleos y 8 GB sin memoria de intercambio. La *tasa de error de palabras* (WER) es la proporción de palabras mal escritas frente a una transcripción humana, como media de cinco idiomas sobre grabaciones de cinco minutos de habla leída. La velocidad se escribe `×` y se lee como horas de audio por hora de reloj. La memoria es la memoria residente del proceso, muestreada cada 0.2 segundos.

## La configuración predeterminada

| Aspecto | Valor predeterminado | Página |
|---|---|---|
| Modelo | Cohere Transcribe 2.0 nano: 456 millones de parámetros, licencia Apache 2.0 | [Modelos de voz](page:studies/speech-models) |
| Entorno de ejecución | PyTorch en el procesador, pesos de 32 bits | [Modelos de voz](page:studies/speech-models) |
| Corte del audio | Intervalos de habla de como máximo 28 segundos, localizados por un detector de voz | [Lotes y paralelismo](page:studies/batching-and-parallelism) |
| Lotes | 4 tramos por lote, ordenados antes por duración | [Lotes y paralelismo](page:studies/batching-and-parallelism) |
| Tiempos de palabra | Del modelo. Cada subtítulo empieza 0.4 segundos antes, para corregir su retraso constante | [Modelos de voz](page:studies/speech-models) |
| Idioma | Las marcas de idioma del propio modelo; ningún segundo modelo | [Identificación del idioma](page:studies/language-identification) |
| Limpieza del audio | Ninguna. Solo la extracción del audio como un canal a 16 kHz | [Limpieza del audio](page:studies/audio-cleaning) |
| Proceso | Un proceso con el modelo cargado una sola vez | [Lotes y paralelismo](page:studies/batching-and-parallelism) |
| Paralelismo | 3 transcripciones a la vez con 6 hilos cada una | [Lotes y paralelismo](page:studies/batching-and-parallelism) |
| Contenedor | 20 núcleos, 8 GB, sin memoria de intercambio | [Visión general del estudio](page:studies/overview) |

## Lo que se obtiene

| Medida | Configuración de referencia | Configuración predeterminada |
|---|---|---|
| WER, media de cinco idiomas | 8.21 % | 3.38 % |
| Intervalo del 95 % | De 5.7 % a 11.1 % | De 2.6 % a 4.4 % |
| Frases omitidas, de 125 | 3 | 0 |
| Velocidad, una transcripción en 8 hilos | 4.5× | 31.8× |
| Minutos de máquina por hora de audio, una transcripción | 13.3 | 1.9 |
| Memoria máxima, una transcripción | 3.6 GB | 4.2 GB |
| WER en español con ruido y con otras voces 10 dB por debajo del habla | Sin medir | 3.0 % y 4.4 % |
| Puntuación y mayúsculas, F1 | 73.4 % y 86.2 % | 77.8 % y 88.1 % |
| Velocidad con una cola de diez grabaciones reales, 3 × 6 | Sin medir | 38.8× |

La *configuración de referencia* es la que se usaba antes del estudio: Whisper medium con `faster-whisper`, pesos de 8 bits, un beam de 5 y un tramo cada vez.

La configuración predeterminada comete menos de la mitad de los errores, no omite ninguna frase y es unas siete veces más rápida con los mismos 8 hilos. Usa 0.6 GB más de memoria.

## Por qué la respaldan las cifras

- **Exactitud.** Tiene la WER más baja de las 36 ejecuciones medidas y no omite ninguna frase.
- **Velocidad.** Los lotes ordenados dan 31.8× con una transcripción en 8 hilos, y tres transcripciones a la vez aprovechan mejor los 20 núcleos que una con más hilos.
- **Memoria.** Tres transcripciones a la vez comparten una sola copia del modelo y caben en 8 GB: 5.0 GB muestreados. Los lotes ordenados de 8 alcanzan 46.1× en la prueba de carga, un 19 % más, pero muestrean 6.5 GB, a menos de 1.5 GB del límite de 8 GB; los lotes de 4 mantienen ese margen.
- **Un modelo para todo.** El mismo modelo identifica el idioma y da los tiempos de palabra, así que no hay que cargar nada más.
- **Los demás entornos de ejecución son más lentos.** Con el entorno de Rust, el mismo modelo da el mismo texto y los mismos tiempos, pero alcanza 25.8× en la prueba de carga con un proceso de 8 hilos, dos procesos no caben en 8 GB con grabaciones completas y no devuelve el idioma. Con llama.cpp usa 1.6 GB por transcripción en lugar de unos 4 GB, pero alcanza 24.8× y no da tiempos de palabra ni idioma.
- **La limpieza no ayuda.** Ninguna estrategia reduce los errores de forma constante.

## Lo que cuesta

### Memoria

| Parte | Memoria |
|---|---|
| Transcripción, 3 × 6, muestreada en la prueba de carga | 5.0 GB |
| Picos reales observados con 3 transcripciones a la vez | 6.4 GB |
| Límite del contenedor | 8 GB |

La prueba de carga ejecutó otro modelo que exige mucha CPU junto a la transcripción, en su propio contenedor, para cargar la máquina como lo haría el uso real. Con los 2.0 GB muestreados para esa carga y 1.5 GB reservados para el resto de un despliegue, el total fue de 8.5 GB de los 12 GB de la máquina para la que se planificó el estudio. Con el pico de esa carga en su lugar, 2.7 GB, el total es de 9.2 GB.

Los picos reales están por encima de los muestreados. La configuración predeterminada mantiene la memoria muestreada al menos 1.5 GB por debajo del límite.

### Tiempo de máquina

| Paso | Tiempo por hora de audio |
|---|---|
| Extraer el audio | 4.8 segundos |
| Transcribir, tres a la vez en la prueba de carga | 60 / 38.8 = 1.55 minutos |
| Transcribir con la configuración de referencia, una cada vez | 13.3 minutos |

La cola de las diez grabaciones reales, unas 4.3 horas de audio, tardó 6.6 minutos.

## Del estudio a ENGINE_MODEL

El motor del servicio incluye un catálogo de modelos. `ENGINE_MODEL` nombra el que transcribe. Esta tabla recorre todos los modelos del estudio e indica si están en el catálogo y con qué nombre. Whisper medium, Whisper large-v3 turbo y las dos ejecuciones de Parakeet están en el catálogo para despliegues con otras restricciones; véase [Elegir un modelo](page:guides/choose-a-model).

| Modelo en el estudio | Entorno de ejecución y ajustes en el estudio | `ENGINE_MODEL` | Notas |
|---|---|---|---|
| Cohere Transcribe 2.0 nano | PyTorch, pesos de 32 bits | `cohere-transcribe-2.0-nano` | El predeterminado. El motor ordena las regiones por duración, como la configuración predeterminada |
| Cohere Transcribe 2.0 nano | Rust + libtorch | No incluido | Un proceso por transcripción: tres no caben en 8 GB. No devuelve el idioma |
| Cohere Transcribe 2.0 nano | llama.cpp con GGUF | No incluido | Sin tiempos de palabra ni idioma, rechaza el audio largo y era experimental cuando se midió |
| Cohere Transcribe 2.0, el modelo grande | PyTorch, bf16 | No incluido | Detenido en la prueba previa: 0.88 veces el tiempo real |
| Qwen3-ASR 1.7B | PyTorch, bf16 | No incluido | Detenido en la prueba previa: 0.98 veces el tiempo real |
| Granite Speech 5.0 2B | PyTorch, bf16 | No incluido | Detenido en la prueba previa: 0.3 veces el tiempo real. El italiano no está entre sus idiomas |
| Rumble 2 Flash | PyTorch, pesos de 32 bits | `rumble-2-flash` | 4.07 %, 11.3×, 4.1 GB. En el motor no da tiempos de palabra ni identifica idiomas |
| Qwen3-ASR 0.6B | PyTorch, pesos de 32 bits | No incluido | Más lento y menos exacto que Whisper large-v3 turbo, y con más memoria: 5.55 % a 5.3× con 5.2 GB, frente a 4.41 % a 10.0× con 3.9 GB |
| Parakeet-TDT 0.6B v3 | ONNX, pesos de 32 bits | `parakeet-tdt-0.6b-v3` | 4.67 %, 19.7×, 3.4 GB. Escribe el idioma que oye sin que se le indique. 9.4 % con ruido, y solo caben dos a la vez en 8 GB |
| Parakeet-TDT 0.6B v3 | ONNX, int8 | `parakeet-tdt-0.6b-v3-int8` | 5.69 %, 27.7×, 2.6 GB |
| Canary 1B v2 | ONNX, int8 | `canary-1b-v2-int8` | 5.10 %, 8.0×, 3.6 GB |
| Whisper large-v3 turbo | `faster-whisper`, int8 | `whisper-large-v3-turbo` | El motor lo ejecuta con un beam de 1 y en lotes, los ajustes que dieron 4.41 % a 10.0× con 2.9 GB, y unos 10× con varias a la vez. El mejor con ruido en español (de 1.8 % a 2.1 %) y el de tiempos de subtítulo más próximos sin corrección |
| Whisper large-v3 turbo | `faster-whisper`, pesos de 32 bits | No es una entrada del catálogo | 4.19 %, a 4.5× y con 6.3 GB. Un catálogo propio puede asignar `float32` a `compute_type` |
| Whisper large-v3 turbo | OpenVINO, int8 | No incluido | 4.95 % a 8.2×, con una frase omitida: no mejora a `faster-whisper` |
| Whisper large-v3 turbo | `whisper.cpp`, 5 bits | No incluido | 38.28 %: repite texto en inglés |
| Whisper large-v3 | `faster-whisper`, int8 | `whisper-large-v3` | 4.52 % a 5.6× con un beam de 1 y lotes de 8, y 7.7 GB de memoria máxima en el estudio |
| Whisper medium | `faster-whisper`, int8 | `whisper-medium` | El motor lo ejecuta con un beam de 1 y en lotes: 4.97 % a 10.4× con 4.5 GB, sin frases omitidas. La configuración de referencia del estudio, con un beam de 5 y un tramo cada vez, dio 8.21 % a 4.5× |
| Whisper small | `faster-whisper`, int8 | `whisper-small` | 9.08 % a 13.9× en el estudio, con un beam de 5 y un tramo cada vez. No se midió tal como lo ejecuta el motor |
| Whisper base | Medido solo como detector de idioma | `whisper-base` | 100 % de los fragmentos de 10 segundos; 308 ms por fragmento de 30 segundos |
| Whisper tiny | Medido solo como detector de idioma | `whisper-tiny` | 100 % de los fragmentos de 10 segundos; 202 ms por fragmento de 30 segundos. El motor lo carga para identificar los idiomas junto a cualquier modelo principal que no sea Cohere Transcribe |
| ECAPA VoxLingua107 | Detector de idioma | No incluido | No es más exacto que Whisper tiny, es más lento (569 ms frente a 202 ms) y usa más memoria (1.2 GB frente a 0.8 GB) |

Los modelos que el estudio examinó y no ejecutó se enumeran, cada uno con su motivo, en [Modelos de voz](page:studies/speech-models). Ninguno de ellos está en el catálogo.

Un modelo que no está en el catálogo puede ejecutarse de todos modos si uno de los adaptadores del motor admite su formato. Véase [Añadir un modelo propio](page:guides/add-your-own-model).

## En qué se aparta el servicio del estudio

El servicio ejecuta la configuración predeterminada con estas diferencias. El estudio no midió ninguna de ellas.

| Tema | Estudio | Servicio |
|---|---|---|
| Ranuras, hilos y lote | 3 transcripciones de 6 hilos, lotes de 4 | Por defecto, el motor planifica a partir de los núcleos y la memoria de su contenedor: como máximo 8 hilos por ranura y lotes de 8; 2 ranuras de 8 hilos en el contenedor de producción de 20 núcleos y 6 GiB, donde no cabe una tercera ranura (véase [Eficiencia del motor](page:studies/engine-efficiency)). Para usar el punto del estudio en 8 GB, defina `ENGINE_SLOTS=3`, `ENGINE_THREADS_PER_SLOT=6` y `ENGINE_BATCH_SIZE=4` |
| Qué se ejecuta a la vez | Tres grabaciones completas | Ventanas de unos diez minutos de un medio. Cada ranura del motor trabaja en una ventana |
| Idioma | Uno por grabación, a partir de 3 ventanas de 20 segundos | Uno por región, a partir de sus primeros 10 segundos (`LANGUAGE_SAMPLE_SECONDS`) |
| Detector junto a otros modelos | Medido aparte, no como parte de la configuración | `whisper-tiny`, cargado junto a cualquier modelo principal que no sea Cohere Transcribe |
| Varios modelos | Un modelo | Un modelo principal y, opcionalmente, otros modelos para algunos idiomas (`ENGINE_LANGUAGE_ROUTES`) |

Véase [Despliegue y dimensionamiento](page:guides/deployment-and-sizing) y [Ventanas y capacidad](page:concepts/windows-and-capacity).

## El motor en el contenedor de producción

Después se midió el motor con su propio plan en un contenedor como el de producción, 20 núcleos y 6 GiB, en [Eficiencia del motor](page:studies/engine-efficiency). Lo que respalda para ese contenedor:

| Ajuste | Valor | Por qué |
|---|---|---|
| Recursos del motor | Límite de 20 núcleos y 6 GiB; solicitud de 6 GiB y 10 núcleos | El plan sigue al límite. Con hilos que duermen mientras esperan, el motor mantiene ocupados de 8 a 10 núcleos con la cola llena: la solicitud da esa cifra al planificador |
| `ENGINE_MEMORY_SHARE` | `0.9`, el valor por defecto; quite un `0.8` fijado a mano | Las cifras de memoria del catálogo son picos medidos. Con `0.8` el motor planifica 1 ranura en 6 GiB y transcribe a la mitad de velocidad, más o menos |
| `ENGINE_SLOTS`, `ENGINE_THREADS_PER_SLOT`, `ENGINE_BATCH_SIZE`, `ENGINE_DOWNLOADS` | Sin definir | El plan es de 2 ranuras de 8 hilos, lotes de 8, 1 carril de análisis de 2 hilos y 2 descargas: 20 hilos para 20 núcleos. Una tercera ranura llegó a 6074 MiB de 6144 MiB |
| `OMP_WAIT_POLICY` | Sin definir | El motor hace que los hilos de OpenMP duerman mientras esperan |
| `LANGUAGE_CANDIDATES` | Los idiomas de sus medios, como `es,en,fr,pt,it`, cuando las solicitudes llegan sin el suyo | Eligiendo entre todos los idiomas, algunos tramos se escriben en idiomas que nadie habla (véase [Clases completas](page:studies/language-identification#clases-completas)) |
| `ENGINE_LANGUAGE_MODEL` | Sin definir: Cohere Transcribe dice los idiomas | Difiere del juez la mitad de veces que `whisper-tiny`, que es la elección cuando importa más el tiempo |
| `ENGINE_ANALYSIS_THREADS` | `4` cuando las solicitudes llegan sin su idioma | El carril de análisis dice entonces los idiomas en poco más de la mitad de tiempo, y las ranuras conservan 7 hilos cada una y transcriben igual de rápido; con 8 hilos fijados a mano no fue más rápido. En una cola llena el carril sigue marcando el ritmo: 26.6 horas de audio por hora, frente a 35.9 con Whisper tiny |

## Antes de confiar en estas cifras

Las limitaciones del estudio se aplican a esta configuración: habla leída, cinco idiomas, solo procesadores, un único equipo de pruebas cuyos núcleos son más rápidos que los de la máquina para la que se planificó el estudio y memoria muestreada. Se describen en la [Visión general del estudio](page:studies/overview). El orden entre los modelos se mantiene en otra máquina; las velocidades absolutas, no. Mida su propia máquina antes de fijar a mano las ranuras y los hilos.

Cómo se comporta cada modelo dentro del motor de este servicio, con pesos reales, desde el audio hasta las palabras con sus tiempos, se mide en [Comprobación dentro del motor](page:studies/engine-validation).
