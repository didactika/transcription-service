---
title: Comprobación dentro del motor
summary: Cómo se comportó cada modelo del catálogo dentro del motor de voz de este servicio, con pesos reales, desde el audio hasta las palabras con sus tiempos, con las palabras mal escritas, la velocidad, la memoria y el tiempo de carga de cada uno.
order: 55
---

El estudio comparó los modelos fuera del servicio, cada uno en su propio entorno de ejecución. Esta página mide los mismos modelos a través del motor de voz de este servicio, tal como funciona en un despliegue: la imagen del motor de la versión 1.0.0, su interfaz HTTP, su detector de voz, su identificación del idioma y los lotes que forma. Responde a dos preguntas que el estudio no responde: si cada modelo del catálogo funciona de principio a fin dentro del motor y qué velocidad y memoria cabe esperar de cada uno allí.

<img src="asset:study-engine-validation-es.svg" alt="Tasa de error de palabras, velocidad y memoria en uso de cada modelo del catálogo dentro del motor" width="952" height="400" />

## Cómo se hizo la comprobación

| Elemento | Qué se usó |
|---|---|
| Equipo | La estación de trabajo del estudio: Intel Core i9-14900KF, 64 GB, sin tarjeta gráfica. Cada motor se ejecutó solo, en un contenedor limitado a 8 núcleos y 10 GB |
| Ajustes del motor | `ENGINE_SLOTS=1`, `ENGINE_THREADS_PER_SLOT=8`, `ENGINE_BATCH_SIZE=4`; el resto de variables con su valor predeterminado. De una ejecución a otra solo cambió `ENGINE_MODEL` |
| Pesos | Descargados de antemano en la revisión del catálogo y leídos de un volumen local, sin acceso a Hugging Face durante la comprobación |
| Grabaciones | Las cinco grabaciones de habla leída que el estudio usó para la tasa de error, de cinco minutos cada una, en español, inglés, francés, italiano y portugués (conjunto de datos público FLEURS), y la grabación de diez minutos que cambia de idioma entre esos cinco y el alemán |
| Idiomas esperados | `es`, `en`, `fr`, `it`, `pt` y `de` en todas las grabaciones, de modo que el motor tuvo que encontrar por sí mismo el idioma de cada región |
| Pasos por grabación | `POST /engine/v1/media` para prepararla (leer el audio, encontrar el habla, identificar el idioma de cada región); `POST /engine/v1/media/{media_id}/windows` con todas las regiones, 40 regiones por llamada; `DELETE /engine/v1/media/{media_id}` para liberarla |

El plano de control no formó parte de la comprobación: las llamadas fueron directamente al motor, las mismas que hace el `worker`. Lo que añade el plano de control se mide en [Despliegue y dimensionamiento](page:guides/deployment-and-sizing).

## Qué significa cada columna

| Columna | Significado |
|---|---|
| Identifica el idioma con | El modelo que identificó el idioma de cada región. Cohere Transcribe lo hace por sí mismo; junto a cualquier otro modelo principal, el motor carga Whisper tiny para esa tarea (véase [Modelos](page:concepts/models)) |
| WER, media de cinco idiomas | La *tasa de error de palabras*: la parte de palabras sustituidas, omitidas o añadidas frente a la transcripción escrita por una persona, promediada sobre las cinco grabaciones de un idioma cada una. Aquí es aproximada: el texto se pasa a minúsculas y se le quita la puntuación, pero los números no se escriben con letras, así que un modelo que escribe `21` donde la transcripción dice *veintiuno* suma un error. Por eso es más alta que las cifras del estudio; sirve para comparar entre sí las filas de esta tabla |
| WER, grabación mezclada | Lo mismo sobre la grabación de diez minutos, en la que el motor además tiene que encontrar dónde empieza y termina cada idioma |
| Velocidad, proceso completo | Duración de las seis grabaciones, 36.0 minutos en total, dividida entre el tiempo de reloj de prepararlas y transcribirlas. `20×` significa veinte minutos de audio en un minuto |
| Velocidad, solo transcripción | Lo mismo sin la preparación: solo las llamadas que transcriben las regiones |
| Memoria en uso | Memoria del contenedor tras las seis grabaciones, con todos los modelos que cargó: el modelo principal y, cuando es otro, Whisper tiny. Es una lectura al final, no el máximo |
| Tiempo de carga | Desde el arranque del contenedor hasta que el motor respondió que estaba listo, con los pesos ya en el volumen local |

## Resultados

| `ENGINE_MODEL` | Identifica el idioma con | WER, media de cinco idiomas | WER, grabación mezclada | Velocidad, proceso completo | Velocidad, solo transcripción | Memoria en uso | Tiempo de carga |
|---|---|---|---|---|---|---|---|
| `cohere-transcribe-2.0-nano` | él mismo | 5.8 % | 4.1 % | 23.2× | 39.3× | 2.48 GiB | 4.1 s |
| `rumble-2-flash` | `whisper-tiny` | 6.2 % | 3.7 % | 16.1× | 18.6× | 2.88 GiB | 6.3 s |
| `canary-1b-v2-int8` | `whisper-tiny` | 6.3 % | 4.9 % | 10.8× | 11.8× | 2.48 GiB | 6.4 s |
| `parakeet-tdt-0.6b-v3` | `whisper-tiny` | 6.8 % | 5.0 % | 17.5× | 20.8× | 3.17 GiB | 14.5 s |
| `whisper-large-v3-turbo` | `whisper-tiny` | 7.4 % | 5.5 % | 12.4× | 13.8× | 2.52 GiB | 4.2 s |
| `whisper-large-v3` | `whisper-tiny` | 8.0 % | 5.2 % | 7.4× | 7.9× | 5.48 GiB | 6.2 s |
| `parakeet-tdt-0.6b-v3-int8` | `whisper-tiny` | 8.1 % | 7.2 % | 22.0× | 27.3× | 2.09 GiB | 6.3 s |
| `whisper-medium` | `whisper-tiny` | 9.5 % | 5.8 % | 11.6× | 12.9× | 2.76 GiB | 4.2 s |
| `whisper-small` | `whisper-tiny` | 13.5 % | 9.0 % | 26.8× | 34.3× | 1.68 GiB | 2.1 s |
| `whisper-base` | `whisper-tiny` | 23.2 % | 17.4 % | 50.9× | 86.6× | 0.89 GiB | 2.1 s |
| `whisper-tiny` | él mismo | 33.8 % | 32.6 % | 67.8× | 145.7× | 0.54 GiB | 2.1 s |

Tasa de error de palabras por idioma, en las grabaciones de cinco minutos:

| `ENGINE_MODEL` | Español | Inglés | Francés | Italiano | Portugués |
|---|---|---|---|---|---|
| `cohere-transcribe-2.0-nano` | 3.7 % | 7.4 % | 9.1 % | 3.6 % | 5.0 % |
| `rumble-2-flash` | 3.7 % | 7.5 % | 11.8 % | 3.8 % | 4.0 % |
| `canary-1b-v2-int8` | 5.0 % | 7.8 % | 9.7 % | 2.7 % | 6.5 % |
| `parakeet-tdt-0.6b-v3` | 4.1 % | 9.3 % | 10.0 % | 4.1 % | 6.7 % |
| `whisper-large-v3-turbo` | 3.9 % | 7.1 % | 14.3 % | 7.9 % | 4.0 % |
| `whisper-large-v3` | 2.9 % | 9.7 % | 13.6 % | 10.9 % | 2.7 % |
| `parakeet-tdt-0.6b-v3-int8` | 6.2 % | 10.5 % | 13.9 % | 3.6 % | 6.3 % |
| `whisper-medium` | 4.9 % | 10.8 % | 17.3 % | 9.5 % | 4.8 % |
| `whisper-small` | 8.4 % | 13.3 % | 21.6 % | 13.1 % | 11.3 % |
| `whisper-base` | 14.4 % | 18.7 % | 35.0 % | 23.5 % | 24.6 % |
| `whisper-tiny` | 23.7 % | 18.7 % | 55.8 % | 34.8 % | 36.1 % |

## Qué muestran los resultados

- Todos los modelos del catálogo transcribieron las seis grabaciones hasta el final. En todas, las palabras llegaron en orden, todos los tiempos cayeron dentro de la grabación y el motor encontró un idioma para cada región.
- En la grabación que cambia de idioma, el motor encontró los mismos idiomas con todos los modelos: el 54 % del habla en español, el 13 % en inglés, el 9 % en alemán, el 9 % en portugués, el 8 % en francés y el 7 % en italiano. Con Cohere Transcribe como identificador, las proporciones fueron 54 %, 12 %, 9 %, 10 %, 8 % y 7 %.
- El orden de calidad es el del estudio. Cohere Transcribe 2.0 nano es el que menos palabras escribe mal, seguido de Rumble 2 Flash, Canary y Parakeet; Whisper large-v3 turbo es el mejor de los modelos Whisper. Whisper large-v3 es mejor que turbo en español y portugués y peor en inglés e italiano.
- Cohere Transcribe está además entre los más rápidos: 23.2× en el proceso completo y 39.3× solo en la transcripción, con 2.48 GiB. Solo Whisper small, base y tiny son más rápidos, con entre dos y seis veces sus errores.
- Preparar una grabación (leer su audio, encontrar el habla e identificar sus idiomas) llevó unos 2.5 segundos por cada cinco minutos de audio con Whisper tiny como identificador, y unos 5.3 segundos con Cohere Transcribe, que identifica los idiomas con su propio modelo, más grande.
- La memoria de la tabla es la de una ranura. Cada ranura más suma la *memoria por transcripción* del modelo en la [Referencia de modelos](page:reference/models), y el motor planifica sus ranuras con esas cifras.

## Cambios en el motor que surgieron de esta comprobación

La primera ejecución de la comprobación encontró tres cosas que corregir antes de la versión 1.0.0. Las cifras de la tabla anterior son las del motor corregido.

| Qué se encontró | Cambio | Efecto |
|---|---|---|
| La configuración de Cohere Transcribe pide pesos en un formato de 16 bits que este procesador no calcula de forma nativa | El motor carga los pesos como números de 32 bits | De unas 2× a 39.3× solo en la transcripción |
| Identificar el idioma de una región costaba casi tanto como transcribirla: Whisper tiny oía cada región entera y la rellenaba con silencio hasta 30 segundos | El identificador oye los primeros 10 segundos de cada región (`LANGUAGE_SAMPLE_SECONDS`) y todas las regiones de una llamada juntas, sin el relleno | La preparación pasa de unos 8 segundos a unos 2.5 segundos por cada cinco minutos; el mismo idioma en todos los tramos de prueba de 10 segundos y en 148 de 152 tramos de prueba de duración variada |
| Whisper oye fragmentos de 30 segundos y rellena con silencio los más cortos; el motor le daba una región, de unos 10 segundos, por fragmento | El motor da a Whisper todas las regiones de un idioma en el orden de la grabación; Whisper une las vecinas en fragmentos de hasta 30 segundos, decodifica varios fragmentos a la vez y escribe sus marcas de tiempo mientras decodifica | Whisper large-v3 turbo pasa de 3.5× a 12.4×, medium de 4.7× a 11.6× y large-v3 de 2.9× a 7.4× en el proceso completo |

Dos notas sobre el último cambio:

- Sin sus marcas de tiempo, Whisper medium y los modelos más pequeños se detenían antes del final de un fragmento largo y omitían frases: Whisper medium escribió mal el 13.6 % de las palabras en español en lugar del 4.4 %. Con las marcas vuelve a escribir el fragmento entero.
- Unir regiones cuesta algo de precisión en los modelos más pequeños. Frente a un fragmento por región, el error medio subió del 11.8 % al 13.5 % con Whisper small, del 21.6 % al 23.2 % con base, del 30.4 % al 33.8 % con tiny y del 7.4 % al 8.0 % con large-v3, mientras que bajó del 8.0 % al 7.4 % con large-v3 turbo y pasó del 9.6 % al 9.5 % con medium.

## Limitaciones de esta comprobación

- La tasa de error es aproximada, como se explica arriba, y procede de habla leída, más limpia que una clase grabada. Ordena los modelos; no predice el error en clases reales. El estudio da las cifras exactas en [Modelos de voz](page:studies/speech-models).
- Una transcripción a la vez en 8 núcleos. Con más ranuras cada una va más despacio y el motor atiende más audio a la vez; [Lotes y paralelismo](page:studies/batching-and-parallelism) lo mide.
- La memoria es una lectura al final de la ejecución, no una muestra del máximo, e incluye el entorno de Python del motor.
