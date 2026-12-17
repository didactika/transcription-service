---
title: Modelos
summary: Una entrada por cada modelo del catálogo incorporado del motor, con su nombre, editor, repositorio y revisión exacta, entorno de ejecución, idiomas, cifras de memoria y las cifras que midió el estudio.
order: 50
---

Esta página describe todos los modelos que el motor conoce sin un archivo de catálogo. El nombre de cada encabezado es el valor que se asigna a `ENGINE_MODEL`, a `ENGINE_LANGUAGE_MODEL` o a una ruta de `ENGINE_LANGUAGE_ROUTES`. Para elegir entre ellos, véase [Elegir un modelo](page:guides/choose-a-model); para un modelo que no está aquí, véase [Añadir un modelo propio](page:guides/add-your-own-model).

## Cómo leer una entrada

| Fila | Significado |
|---|---|
| Editor | Quién publicó el modelo |
| Repositorio y revisión | De dónde descarga el motor los pesos, en Hugging Face, y la revisión exacta que fija |
| Adaptador y entorno de ejecución | La parte del motor que ejecuta el modelo y la biblioteca que hay debajo |
| Memoria de los pesos | `memory_mb` del catálogo: memoria que ocupan los pesos una vez cargados. Es una cifra de planificación del motor, no una medición del estudio |
| Memoria por transcripción | `slot_memory_mb` del catálogo: memoria que ocupa cada transcripción simultánea en su pico. También es una cifra de planificación; la de Cohere Transcribe se midió en el motor ([Eficiencia del motor](page:studies/engine-efficiency)) |
| Identifica idiomas | Si el modelo puede ser el modelo de idiomas |
| Marca tiempos de palabra | Si el modelo da el inicio y el final de cada palabra |
| Estilos de transcripción | `transcript_modes` del catálogo: `verbatim`, y `clean` solo para Cohere Transcribe 2.0 |
| Tramo más largo | `clip_seconds` del catálogo: el máximo que una solicitud puede dar a `region_max_seconds`. 35 s para Cohere Transcribe 2.0 (`max_audio_clip_s` de su extractor de características), 30 s para Whisper (su clip). Parakeet, Canary y Rumble reciben 30 s, el tramo más largo con el que se midió el motor, no un límite propio |
| Medido | Lo que midió el estudio para este modelo |

Las cifras medidas proceden de un único estudio, en estas condiciones:

- **Equipo**: una estación de trabajo con un procesador Intel Core i9-14900KF, sin tarjeta gráfica; el modelo se ejecutó en un contenedor limitado a 20 núcleos y 8 GB.
- **Tasa de error de palabras**: la proporción de palabras mal escritas frente a una transcripción humana, como media del español, el portugués, el francés, el italiano y el inglés, sobre grabaciones de cinco minutos de habla leída. El intervalo es el intervalo de confianza del 95 %.
- **Velocidad**: horas de audio transcritas por hora de reloj, escrita `×`, con una transcripción en 8 hilos.
- **Memoria máxima**: la mayor memoria residente del proceso en esa ejecución, muestreada cada 0.2 segundos.

Cada modelo se publica con su propia licencia. Léala en el repositorio del modelo antes de usarlo.

## Resumen

| Nombre | Idiomas | Identifica idiomas | Marca tiempos de palabra | Memoria de los pesos | Memoria por transcripción | Tasa de error de palabras | Velocidad |
|---|---|---|---|---|---|---|---|
| `cohere-transcribe-2.0-nano` | 14 | Sí | Sí | 2048 MB | 1280 MB | 3.38 % | 31.8× |
| `rumble-2-flash` | 45 | No | No | 2560 MB | 1024 MB | 4.07 % | 11.3× |
| `whisper-large-v3-turbo` | 99 | Sí | Sí | 1792 MB | 768 MB | 4.41 % | 10.0× |
| `whisper-large-v3` | 99 | Sí | Sí | 4352 MB | 1280 MB | 4.52 % | 5.6× |
| `whisper-medium` | 99 | Sí | Sí | 1792 MB | 768 MB | 4.97 % | 10.4× |
| `whisper-small` | 99 | Sí | Sí | 896 MB | 512 MB | 9.08 % | 13.9× |
| `whisper-base` | 99 | Sí | Sí | 384 MB | 384 MB | Sin medir | Sin medir |
| `whisper-tiny` | 99 | Sí | Sí | 192 MB | 256 MB | Sin medir | Sin medir |
| `parakeet-tdt-0.6b-v3` | 25 | No | Sí | 2816 MB | 640 MB | 4.67 % | 19.7× |
| `parakeet-tdt-0.6b-v3-int8` | 25 | No | Sí | 2048 MB | 640 MB | 5.69 % | 27.7× |
| `canary-1b-v2-int8` | 25 | No | Sí | 2304 MB | 768 MB | 5.10 % | 8.0× |

## Listas de idiomas

Tres de las familias comparten una lista. Los códigos son los que escribe el catálogo y usa la API.

### Los 14 idiomas de Cohere Transcribe

`ar` árabe, `de` alemán, `el` griego, `en` inglés, `es` español, `fr` francés, `it` italiano, `ja` japonés, `ko` coreano, `nl` neerlandés, `pl` polaco, `pt` portugués, `vi` vietnamita, `zh` chino.

### Los 99 idiomas de Whisper

```text
af am ar as az ba be bg bn bo br bs ca cs cy da de el en es et eu fa fi fo fr gl gu ha haw he hi hr ht hu hy id is it
ja jw ka kk km kn ko la lb ln lo lt lv mg mi mk ml mn mr ms mt my ne nl nn no oc pa pl ps pt ro ru sa sd si sk sl sn so
sq sr su sv sw ta te tg th tk tl tr tt uk ur uz vi yi yo zh
```

### Los 25 idiomas europeos de Parakeet y Canary

```text
bg cs da de el en es et fi fr hr hu it lt lv mt nl pl pt ro ru sk sl sv uk
```

### Los 45 idiomas de Rumble 2 Flash

`af` afrikáans, `ar` árabe, `bn` bengalí, `bs` bosnio, `ca` catalán, `ceb` cebuano, `cs` checo, `da` danés, `de` alemán, `el` griego, `en` inglés, `es` español, `eu` euskera, `fa` persa, `fi` finés, `fil` filipino, `fr` francés, `hi` hindi, `hr` croata, `hu` húngaro, `id` indonesio, `is` islandés, `it` italiano, `ja` japonés, `ko` coreano, `lt` lituano, `lv` letón, `mk` macedonio, `ms` malayo, `mt` maltés, `nb` noruego, `nl` neerlandés, `pl` polaco, `pt` portugués, `ro` rumano, `ru` ruso, `sq` albanés, `sr` serbio, `sv` sueco, `th` tailandés, `tr` turco, `uk` ucraniano, `vi` vietnamita, `yue` cantonés, `zh` chino.

## Cohere Transcribe

### `cohere-transcribe-2.0-nano`

El modelo predeterminado. Un modelo de voz de 456 millones de parámetros que transcribe, identifica el idioma y marca el tiempo de cada palabra.

| | |
|---|---|
| Modelo | Cohere Transcribe 2.0 nano |
| Editor | Cohere (repositorio de Cohere Labs) |
| Licencia | Apache 2.0 |
| Repositorio | `CohereLabs/cohere-transcribe-2.0-nano` |
| Revisión | `5c711e69110b7a9759876fe2e1ad4d831ab7bdc8` |
| Adaptador y entorno de ejecución | `cohere`; PyTorch mediante `transformers`, pesos de 32 bits |
| Idiomas | Los 14 idiomas de Cohere Transcribe |
| Memoria de los pesos | 2048 MB |
| Memoria por transcripción | 1280 MB, medidos en el motor con lotes de 8 |
| Memoria de un carril de análisis | 768 MB (`analysis_memory_mb`) |
| Identifica idiomas | Sí, a partir de las marcas de idioma del propio modelo |
| Marca tiempos de palabra | Sí |

| Medido | Valor |
|---|---|
| Tasa de error de palabras | 3.38 % (intervalo de 2.6 % a 4.4 %) |
| Velocidad, lotes de 4 ordenados por duración | 31.8× |
| Velocidad, lotes de 8 ordenados por duración | 33.3× |
| Memoria máxima, lotes de 4 | 4.2 GB |
| Memoria máxima, lotes de 8 | 4.6 GB |
| Frases completas omitidas | 0 de 125 |
| Puntuación y mayúsculas, F1 | 77.8 % y 88.1 % |
| Tasa de error de palabras con ruido, música y otras voces a 10 dB (español) | 3.0 %, 2.3 % y 4.4 %; 3.0 % sin alteraciones |
| Diez grabaciones a la vez en una cola, 3 transcripciones × 6 hilos, lotes de 4 | 38.8× con 5.0 GB |

## Whisper

Los modelos Whisper los publicó OpenAI. El motor los ejecuta convertidos al formato CTranslate2, desde los repositorios que se indican en cada entrada, mediante la biblioteca `faster-whisper`, con pesos de 8 bits (`compute_type` `int8`), un *beam* de 1 y las regiones decodificadas en lotes. Todos conocen los 99 idiomas de Whisper, identifican idiomas y marcan tiempos de palabra.

El estudio midió los modelos Whisper con varias configuraciones. Las cifras siguientes son las de la configuración más próxima a cómo ejecuta el motor cada modelo; [Modelos de voz](page:studies/speech-models) las recoge todas.

### `whisper-tiny`

El Whisper más pequeño. El motor lo carga por defecto para identificar los idiomas junto a cualquier modelo principal que no sea Cohere Transcribe.

| | |
|---|---|
| Repositorio | `Systran/faster-whisper-tiny` |
| Revisión | `d90ca5fe260221311c53c58e660288d3deb8d356` |
| Memoria de los pesos | 192 MB |
| Memoria por transcripción | 256 MB |

| Medido | Valor |
|---|---|
| Como modelo de transcripción | Sin medir |
| Como detector de idioma, fragmentos de 3, 10 y 30 segundos, 20 fragmentos por idioma | 98.0 %, 100.0 % y 100.0 % de aciertos |
| Tiempo para identificar el idioma de un fragmento de 30 segundos, 8 hilos | 202 ms |
| Memoria como detector de idioma | 0.8 GB |

### `whisper-base`

| | |
|---|---|
| Repositorio | `Systran/faster-whisper-base` |
| Revisión | `ebe41f70d5b6dfa9166e2c581c45c9c0cfc57b66` |
| Memoria de los pesos | 384 MB |
| Memoria por transcripción | 384 MB |

| Medido | Valor |
|---|---|
| Como modelo de transcripción | Sin medir |
| Como detector de idioma, fragmentos de 3, 10 y 30 segundos | 98.0 %, 100.0 % y 100.0 % de aciertos |
| Tiempo para identificar el idioma de un fragmento de 30 segundos, 8 hilos | 308 ms |

### `whisper-small`

| | |
|---|---|
| Repositorio | `Systran/faster-whisper-small` |
| Revisión | `536b0662742c02347bc0e980a01041f333bce120` |
| Memoria de los pesos | 896 MB |
| Memoria por transcripción | 512 MB |

| Medido | Valor |
|---|---|
| Tasa de error de palabras, región a región, beam 5 | 9.08 % |
| Velocidad | 13.9× |
| Memoria máxima | 1.4 GB |
| Como detector de idioma, fragmentos de 3, 10 y 30 segundos | 99.0 %, 100.0 % y 100.0 % de aciertos |

El estudio no midió este modelo en lotes con un beam de 1, que es como lo ejecuta el motor.

### `whisper-medium`

| | |
|---|---|
| Repositorio | `Systran/faster-whisper-medium` |
| Revisión | `08e178d48790749d25932bbc082711ddcfdfbc4f` |
| Memoria de los pesos | 1792 MB |
| Memoria por transcripción | 768 MB |

| Medido | Valor |
|---|---|
| Tasa de error de palabras, lotes de 8, beam 1 | 4.97 % (intervalo de 4.1 % a 6.4 %) |
| Velocidad | 10.4× |
| Memoria máxima | 4.5 GB |
| Frases completas omitidas | 0 de 125 |

### `whisper-large-v3`

| | |
|---|---|
| Repositorio | `Systran/faster-whisper-large-v3` |
| Revisión | `edaa852ec7e145841d8ffdb056a99866b5f0a478` |
| Memoria de los pesos | 4352 MB |
| Memoria por transcripción | 1280 MB |

| Medido | Valor |
|---|---|
| Tasa de error de palabras, lotes de 8, beam 1 | 4.52 % |
| Velocidad | 5.6× |
| Memoria máxima | 7.7 GB |
| Frases completas omitidas | 0 de 125 |

### `whisper-large-v3-turbo`

| | |
|---|---|
| Repositorio | `mobiuslabsgmbh/faster-whisper-large-v3-turbo` |
| Revisión | `0a363e9161cbc7ed1431c9597a8ceaf0c4f78fcf` |
| Memoria de los pesos | 1792 MB |
| Memoria por transcripción | 768 MB |

| Medido | Valor |
|---|---|
| Tasa de error de palabras, lotes de 8, beam 1 | 4.41 % |
| Velocidad | 10.0× |
| Memoria máxima, lotes de 8 | 3.9 GB |
| Memoria máxima, lotes de 4 | 2.9 GB, con la misma tasa de error de palabras y la misma velocidad |
| Frases completas omitidas | 0 de 125 |
| Tasa de error de palabras con ruido, música y otras voces a 10 dB (español) | 1.9 %, 1.8 % y 1.8 %; 2.1 % sin alteraciones |
| Inicio de los subtítulos frente a la referencia | 110 ms de mediana, el más próximo del estudio sin corrección |

## Parakeet y Canary

Dos modelos publicados por NVIDIA. El motor ejecuta sus exportaciones ONNX, desde los repositorios que se indican en cada entrada, mediante la biblioteca `onnx-asr` sobre ONNX Runtime. Ambos conocen los 25 idiomas europeos y marcan los tiempos de los fragmentos de palabra que escriben, a partir de los cuales el motor construye las palabras. No identifican idiomas: para ello el motor carga Whisper tiny.

### `parakeet-tdt-0.6b-v3`

Parakeet TDT 0.6B v3 con pesos de 32 bits. Escribe el idioma que oye, entre los que conoce, sin que se le indique cuál es.

| | |
|---|---|
| Repositorio | `istupakov/parakeet-tdt-0.6b-v3-onnx` |
| Revisión | `8f23f0c03c8761650bdb5b40aaf3e40d2c15f1ce` |
| Nombre para `onnx-asr` | `nemo-parakeet-tdt-0.6b-v3` |
| Memoria de los pesos | 2816 MB |
| Memoria por transcripción | 640 MB |

| Medido | Valor |
|---|---|
| Tasa de error de palabras | 4.67 % (intervalo de 3.7 % a 6.1 %) |
| Velocidad | 19.7× |
| Memoria máxima | 3.4 GB |
| Frases completas omitidas | 0 de 125 |
| Tasa de error de palabras con ruido, música y otras voces a 10 dB (español) | 9.4 %, 6.8 % y 4.8 %; 3.3 % sin alteraciones |

### `parakeet-tdt-0.6b-v3-int8`

El mismo modelo con pesos de 8 bits: más pequeño y más rápido, con más errores.

| | |
|---|---|
| Repositorio | `istupakov/parakeet-tdt-0.6b-v3-onnx` |
| Revisión | `8f23f0c03c8761650bdb5b40aaf3e40d2c15f1ce` |
| Nombre para `onnx-asr` | `nemo-parakeet-tdt-0.6b-v3`, con `quantization` `int8` |
| Memoria de los pesos | 2048 MB |
| Memoria por transcripción | 640 MB |

| Medido | Valor |
|---|---|
| Tasa de error de palabras | 5.69 % (intervalo de 4.7 % a 7.2 %) |
| Velocidad | 27.7× |
| Memoria máxima | 2.6 GB |
| Frases completas omitidas | 0 de 125 |

### `canary-1b-v2-int8`

Canary 1B v2 con pesos de 8 bits. Hay que indicarle el idioma del audio, cosa que hace el motor.

| | |
|---|---|
| Repositorio | `istupakov/canary-1b-v2-onnx` |
| Revisión | `5ebc1520cef7b6b318b3526ad17adbfe00bc1bfc` |
| Nombre para `onnx-asr` | `nemo-canary-1b-v2`, con `quantization` `int8` y `takes_language` |
| Memoria de los pesos | 2304 MB |
| Memoria por transcripción | 768 MB |

| Medido | Valor |
|---|---|
| Tasa de error de palabras | 5.10 % |
| Velocidad | 8.0× |
| Memoria máxima | 3.6 GB |
| Frases completas omitidas | 0 de 125 |

## Rumble

### `rumble-2-flash`

Rumble 2 Flash, un modelo de 509 millones de parámetros al que se le pide el trabajo con palabras: el motor le indica el idioma de cada región por su nombre en inglés y el modelo responde con el texto.

| | |
|---|---|
| Editor | Reson8 |
| Licencia | Apache 2.0 |
| Repositorio | `Reson8/Rumble-2-Flash` |
| Revisión | `95bd5f9133a2398e5e48a98c089fe48e122bde97` |
| Adaptador y entorno de ejecución | `prompted`; PyTorch mediante `transformers`, pesos de 32 bits |
| Idiomas | Los 45 idiomas de Rumble 2 Flash |
| Memoria de los pesos | 2560 MB |
| Memoria por transcripción | 1024 MB |
| Identifica idiomas | No. Para ello el motor carga Whisper tiny |
| Marca tiempos de palabra | No. El motor reparte las palabras de cada región a lo largo de ella según su longitud |

| Medido | Valor |
|---|---|
| Tasa de error de palabras | 4.07 % |
| Velocidad | 11.3× |
| Memoria máxima | 4.1 GB |
| Frases completas omitidas | 0 de 125 |

## No es un modelo: `fake`

`ENGINE_MODEL=fake` ejecuta un sustituto sin pesos que declara conocer el inglés, el español, el francés, el portugués y el italiano, y escribe una palabra inventada por segundo. Existe para las pruebas del servicio; no transcribe.

## Modelos del estudio que no están en el catálogo

El estudio midió también modelos que el motor no incluye. [Configuración recomendada](page:studies/recommended-configuration) enumera cada uno con el motivo.
