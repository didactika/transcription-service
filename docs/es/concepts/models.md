---
title: Modelos
summary: Qué es un modelo de voz, las familias de modelos que ejecuta el motor, qué significa int8 y los tres papeles que puede tener un modelo, modelo principal, modelo de idiomas y ruta.
order: 40
---

El motor no contiene una única forma fija de convertir el habla en texto. Carga uno o varios *modelos de voz* y se le puede indicar cuáles. Esta página explica qué son y cómo encajan entre sí. Para las cifras de cada modelo, véase la [Referencia de modelos](page:reference/models); para elegir uno, véase [Elegir un modelo](page:guides/choose-a-model).

## Qué es un modelo de voz

Un *modelo de voz* es un programa que se entrenó con muchas horas de habla grabada y su texto, y que escribe el texto de un tramo de audio que se le entrega. Tiene dos partes que importan a un operador:

| Parte | Qué es |
|---|---|
| *Pesos* | Los números que produjo el entrenamiento. Son archivos de entre cientos de megabytes y unos pocos gigabytes, que se descargan una vez y se cargan en memoria |
| *Entorno de ejecución* | La biblioteca que ejecuta los pesos en el procesador |

Los modelos se diferencian en los idiomas que conocen, en cuántas palabras escriben mal, en lo rápido que trabajan y en cuánta memoria necesitan. Ningún modelo es el mejor en los cuatro aspectos.

El motor descarga los pesos de Hugging Face, un almacén público de modelos, cuando arranca, en una *revisión* exacta (el identificador de una versión fija de los archivos) escrita en su catálogo. Los guarda en `MODEL_DIR` (`/models` en la imagen). Una carpeta que ya contiene esa revisión se usa sin tocar la red, de modo que un motor cuyos pesos ya están en su sitio no necesita acceso a Hugging Face.

## Las familias que ejecuta el motor

Cada familia la gestiona un *adaptador*, la parte del motor que sabe cargar y llamar a un tipo de modelo.

| Familia | Adaptador | Entorno de ejecución | Idiomas | Identifica idiomas | Marca los tiempos de las palabras |
|---|---|---|---|---|---|
| Cohere Transcribe 2.0 nano | `cohere` | PyTorch, mediante la biblioteca `transformers` | 14 | Sí | Sí |
| Whisper (tiny, base, small, medium, large-v3, large-v3 turbo) | `whisper` | CTranslate2, mediante la biblioteca `faster-whisper` | 99 | Sí | Sí |
| NVIDIA Parakeet TDT 0.6B v3 y Canary 1B v2 | `onnx-asr` | ONNX Runtime, mediante la biblioteca `onnx-asr` | 25 europeos | No | Sí, construidos a partir de las porciones de palabra cuyos tiempos marca el modelo |
| Rumble 2 Flash | `prompted` | PyTorch, mediante la biblioteca `transformers` | 45 | No | No: el motor reparte las palabras de cada región a lo largo de ella según su longitud |

Algunas notas sobre la tabla:

- PyTorch, CTranslate2 y ONNX Runtime son tres bibliotecas que ejecutan modelos en un procesador. Un modelo publicado para una no puede cargarse con otra sin convertirlo.
- Un modelo que *identifica idiomas* puede usarse para decidir el idioma de cada región. Uno que no lo hace necesita otro modelo para esa tarea.
- Un modelo que *marca los tiempos de las palabras* indica cuándo empieza y cuándo termina cada palabra. Los segmentos del resultado se cortan a partir de esos tiempos. Rumble 2 Flash escribe el texto de una región sin tiempos, así que el motor asigna a cada palabra una parte de la región proporcional a su longitud. Los segmentos siguen teniendo tiempos, pero menos exactos que con las demás familias.
- El adaptador `prompted` es para los modelos a los que se pregunta con palabras: indica al modelo el idioma de la región por su nombre en inglés.

El motor funciona sin tarjeta gráfica. Todas las cifras de esta documentación se midieron solo con procesadores.

## Qué significa int8

Los pesos de un modelo se guardan normalmente como números decimales de 32 bits. La *cuantización* los guarda con menos bits; *int8* significa números enteros de 8 bits. Los archivos y la memoria se reducen y los cálculos se aceleran, a costa de una pequeña pérdida de exactitud que depende del modelo.

| Dónde | Qué hace el motor |
|---|---|
| Modelos Whisper | Los ejecuta en int8 por defecto (`compute_type`) |
| `parakeet-tdt-0.6b-v3-int8`, `canary-1b-v2-int8` | Son las versiones int8 de esos modelos |
| `parakeet-tdt-0.6b-v3` | Es el mismo Parakeet con pesos de 32 bits: más lento y más grande, con menos errores |
| Cohere Transcribe, Rumble 2 Flash | Se ejecutan con pesos de 32 bits |

Para Parakeet, el estudio midió ambas variantes: un 4.67 % de palabras erróneas a 19.7 horas de audio por hora con pesos de 32 bits, frente a un 5.69 % a 27.7 con int8. Ambas se midieron sin tarjeta gráfica, con una transcripción en 8 hilos, sobre grabaciones de cinco minutos con transcripciones humanas en cinco idiomas. Véase [Modelos de voz](page:studies/speech-models).

## Los tres papeles

### El modelo principal

`ENGINE_MODEL` nombra el *modelo principal*. Transcribe todos los idiomas que no se envían a otro modelo. El valor predeterminado es `cohere-transcribe-2.0-nano`.

### El modelo de idiomas

El *modelo de idiomas* identifica el idioma de cada región antes de que se transcriba (véase [Idiomas y regiones](page:concepts/languages-and-regions)). `ENGINE_LANGUAGE_MODEL` lo nombra. Cuando no está definido:

| Modelo principal | Modelo de idiomas |
|---|---|
| Cohere Transcribe | El propio modelo principal; no se carga nada más |
| Cualquier otro (Whisper distinto de tiny, Parakeet, Canary, Rumble) | Whisper tiny, cargado junto al modelo principal, unos 0.5 GiB más |

Se usa Whisper tiny porque, en el estudio, distinguió los idiomas igual de bien que los modelos Whisper más grandes en una fracción de su tiempo. Cohere Transcribe acierta más en los tramos cortos de las clases reales (véase [Clases completas](page:studies/language-identification#clases-completas)), así que, junto a Cohere Transcribe, nombre Whisper tiny solo cuando importe más el tiempo.

### Rutas de idioma

Una *ruta* envía un idioma a un modelo distinto del principal. `ENGINE_LANGUAGE_ROUTES` las enumera como pares `language=model`:

```bash
ENGINE_MODEL=parakeet-tdt-0.6b-v3-int8
ENGINE_LANGUAGE_ROUTES=ja=whisper-large-v3-turbo,zh=whisper-large-v3-turbo
```

Con este ajuste, Parakeet transcribe sus 25 idiomas europeos y Whisper large-v3 turbo transcribe el japonés y el chino. Las rutas permiten completar un modelo rápido con pocos idiomas con otro más lento que conoce más.

Los idiomas que transcribe el servicio son los del modelo principal más los que tienen ruta.

## Qué se carga y cuándo

| Modelo | Se carga |
|---|---|
| Modelo principal | En el arranque; el motor no está listo hasta que está en memoria |
| Modelo de idiomas | En el arranque, cuando no es el modelo principal |
| Modelos con ruta | La primera vez que llega una región en su idioma. Si sus pesos todavía no están en `MODEL_DIR`, se descargan en ese momento, y esa primera ventana tarda más |

Solo se descargan y se cargan los modelos nombrados. La memoria de cada uno de ellos se descuenta del presupuesto antes de que el motor planifique sus ranuras, por lo que añadir una ruta o un modelo más grande puede reducir el número de ranuras. Véase [Ventanas y capacidad](page:concepts/windows-and-capacity#el-plan-de-capacidad-del-motor).

## El catálogo

La lista de modelos que el motor conoce es su *catálogo*. El motor incluye uno incorporado. Un archivo indicado por `MODELS_FILE` lo sustituye por una lista propia, para un modelo que no está incorporado o para otras cifras de memoria. Véase [Añadir un modelo propio](page:guides/add-your-own-model).

## Ver qué ejecuta un motor

| Llamada | Muestra |
|---|---|
| `GET /v1/languages` | Todos los idiomas que transcribe el servicio, con el modelo de cada uno |
| `GET /v1/operations/engine` | El modelo principal, el modelo de idiomas, las rutas y todos los modelos cargados |

## Un modelo para pruebas

`ENGINE_MODEL=fake` ejecuta un modelo sin pesos que escribe una palabra inventada por cada segundo de habla. Existe para probar el servicio sin descargar nada; no transcribe.
