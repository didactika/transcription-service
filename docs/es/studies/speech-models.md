---
title: Modelos de voz
summary: Todos los modelos de voz, entornos de ejecución y ajustes que midió el estudio, con sus errores por idioma, frases omitidas, puntuación, comportamiento con ruido, exactitud de los tiempos, velocidad y memoria, y los modelos que se detuvieron o quedaron fuera.
order: 20
---

Esta página recoge los resultados de la comparación entre modelos de voz: 39 combinaciones de modelo, entorno de ejecución y ajustes, de doce modelos. Da todas las cifras que midió el estudio para cada una y nombra los modelos que no se midieron, con el motivo.

Las condiciones son las de la [Visión general del estudio](page:studies/overview). En resumen: una estación de trabajo con un procesador Intel Core i9-14900KF y sin tarjeta gráfica; cada modelo por separado en un contenedor de 20 núcleos y 8 GB; una transcripción en 8 hilos; a cada modelo se le indicó el idioma real de la grabación.

<img src="asset:study-speech-models-es.svg" alt="Tasa de error de palabras, velocidad y memoria máxima de cada modelo de voz en su mejor ajuste medido" width="1082" height="424" />

*Cada modelo en su mejor ajuste medido, sobre cinco minutos de habla leída en cada uno de cinco idiomas. La primera fila es el modelo por defecto del servicio; la última, la configuración en uso antes del estudio.*

## Cómo leer las filas

Cada fila de las tablas es un modelo ejecutado por un *entorno de ejecución* (la biblioteca que ejecuta el modelo) con unos ajustes. Los ajustes se nombran así.

| En la fila | Significado |
|---|---|
| PyTorch, `faster-whisper`, ONNX, OpenVINO, `whisper.cpp`, Rust + libtorch, llama.cpp | El entorno de ejecución |
| fp32, float32 | Pesos guardados como números decimales de 32 bits |
| bf16 | Pesos guardados en un formato de 16 bits |
| int8, q8, q5_0, q4 | Pesos guardados con 8, 5 o 4 bits. Más pequeños y normalmente más rápidos, con cierta pérdida de exactitud |
| GGUF | El formato de archivo de llama.cpp |
| tramos de voz | Un *detector de voz*, un pequeño programa que marca dónde habla alguien, corta el audio en intervalos de habla de como máximo 28 segundos. El servicio llama regiones a estos intervalos |
| lotes de N | Se entregan N tramos de audio juntos al modelo |
| ordenados por duración | Los tramos se ordenan por su duración antes de agruparlos en lotes |
| sin lotes, secuencial | Un tramo cada vez |
| beam 1 | El modelo mantiene solo el texto más probable en cada paso. Una fila de Whisper que no dice `beam 1` usó un beam de 5 |
| sin texto previo | A Whisper no se le da como contexto para el tramo siguiente el texto que acaba de escribir |
| sin detector de voz | Se entrega al modelo el audio completo, silencios incluidos |
| tramos fijos de 30 s | El audio se corta cada 30 segundos, caiga donde caiga |
| troceado propio, ventanas de 5 min | Dos formas de cortar el audio en el entorno de Rust: la del propio entorno, o en ventanas de cinco minutos |
| (configuración de referencia) | La configuración que se usaba antes del estudio |

Una fila de Whisper que no nombra lotes ni `secuencial` se ejecutó con un tramo cada vez.

## Los modelos y la prueba previa

Cada modelo transcribió primero un extracto de dos minutos de una grabación real. Los más lentos que 1.5 veces el tiempo real se detuvieron ahí.

| Modelo | Entorno de ejecución y ajustes | Parámetros (millones) | Resultado de la prueba previa |
|---|---|---|---|
| Cohere Transcribe 2.0 nano | PyTorch fp32, lotes de 4 | 456 | superada |
| Cohere Transcribe 2.0 nano | PyTorch fp32, sin lotes | 456 | superada |
| Cohere Transcribe 2.0 nano | PyTorch fp32, lotes de 8 | 456 | superada |
| Cohere Transcribe 2.0 nano | PyTorch fp32, lotes de 8 ordenados por duración | 456 | superada |
| Cohere Transcribe 2.0 nano | Rust + libtorch, tramos de voz | 456 | superada |
| Cohere Transcribe 2.0 nano | PyTorch fp32, lotes de 4 ordenados por duración | 456 | superada |
| Cohere Transcribe 2.0 nano | PyTorch fp32, tramos fijos de 30 s sin detector de voz | 456 | superada |
| Cohere Transcribe 2.0 nano | llama.cpp GGUF q4 + codificador q8 | 456 | superada |
| Cohere Transcribe 2.0 nano | llama.cpp GGUF q8 | 456 | superada |
| Cohere Transcribe 2.0 nano | Rust + libtorch, ventanas de 5 min | 456 | superada |
| Cohere Transcribe 2.0 nano | llama.cpp GGUF bf16 | 456 | superada |
| Cohere Transcribe 2.0 nano | Rust + libtorch, troceado propio | 456 | superada |
| Rumble 2 Flash | PyTorch fp32 | 509 | superada |
| Whisper large-v3-turbo | faster-whisper float32, lotes de 8, beam 1 | 809 | superada |
| Whisper large-v3-turbo | faster-whisper int8, secuencial, beam 1, sin texto previo | 809 | superada |
| Whisper large-v3-turbo | faster-whisper int8, lotes de 16, beam 1 | 809 | superada |
| Whisper large-v3-turbo | faster-whisper int8, lotes de 4, beam 1 | 809 | superada |
| Whisper large-v3-turbo | faster-whisper int8, lotes de 8, beam 1 | 809 | superada |
| Whisper large-v3 | faster-whisper int8, lotes de 8, beam 1 | 1550 | superada |
| Parakeet-TDT 0.6B v3 | ONNX fp32 | 600 | superada |
| Whisper large-v3-turbo | faster-whisper int8, secuencial, beam 1 | 809 | superada |
| Whisper large-v3-turbo | OpenVINO int8 | 809 | superada |
| Whisper medium | faster-whisper int8, lotes de 8, beam 1 | 769 | superada |
| Canary 1B v2 | ONNX int8 | 978 | superada |
| Whisper large-v3 | faster-whisper int8, lotes de 4 | 1550 | superada |
| Qwen3-ASR 0.6B | PyTorch fp32 | 938 | superada |
| Parakeet-TDT 0.6B v3 | ONNX int8 | 600 | superada |
| Whisper large-v3-turbo | faster-whisper int8 | 809 | superada |
| Whisper large-v3-turbo | faster-whisper int8, secuencial, beam 1, sin detector de voz | 809 | superada |
| Whisper large-v3-turbo | faster-whisper int8, lotes de 16 | 809 | superada |
| Whisper large-v3-turbo | faster-whisper int8, lotes de 8 | 809 | superada |
| Whisper medium | faster-whisper int8, lotes de 8 | 769 | superada |
| Whisper medium | faster-whisper int8, beam 1 | 769 | superada |
| Whisper medium | faster-whisper int8 (configuración de referencia) | 769 | superada |
| Whisper small | faster-whisper int8 | 244 | superada |
| Whisper large-v3-turbo | whisper.cpp q5_0 | 809 | superada |
| Cohere Transcribe 2.0 (2B) | PyTorch bf16 | 2000 | detenido: 0.88× tiempo real |
| Granite Speech 5.0 2B | PyTorch bf16 (sin italiano oficial) | 2313 | detenido: 0.3× tiempo real |
| Qwen3-ASR 1.7B | PyTorch bf16 | 2038 | detenido: 0.98× tiempo real |

## Palabras erróneas

La *tasa de error de palabras* (WER) es la proporción de palabras sustituidas, omitidas o insertadas frente a una transcripción escrita por una persona. Se midió sobre grabaciones de cinco minutos de habla leída, una por idioma, y la media es la de los cinco idiomas. El *intervalo del 95 %* es el intervalo de confianza de esa media. La *tasa de error de caracteres* (CER) es el mismo cómputo sobre caracteres.

| Modelo y ajustes | WER (media) | Intervalo del 95 % | Español | Portugués | Francés | Italiano | Inglés | CER |
|---|---|---|---|---|---|---|---|---|
| Cohere Transcribe 2.0 nano · PyTorch fp32, lotes de 4 | 3.38 % | 2.6 % – 4.4 % | 2.4 % | 3.0 % | 3.3 % | 1.8 % | 6.5 % | 1.51 % |
| Cohere Transcribe 2.0 nano · PyTorch fp32, sin lotes | 3.38 % | 2.6 % – 4.4 % | 2.4 % | 3.0 % | 3.3 % | 1.8 % | 6.5 % | 1.51 % |
| Cohere Transcribe 2.0 nano · PyTorch fp32, lotes de 8 | 3.38 % | 2.6 % – 4.4 % | 2.4 % | 3.0 % | 3.3 % | 1.8 % | 6.5 % | 1.51 % |
| Cohere Transcribe 2.0 nano · PyTorch fp32, lotes de 8 ordenados por duración | 3.38 % | 2.6 % – 4.4 % | 2.4 % | 3.0 % | 3.3 % | 1.8 % | 6.5 % | 1.51 % |
| Cohere Transcribe 2.0 nano · Rust + libtorch, tramos de voz | 3.38 % | 2.6 % – 4.4 % | 2.4 % | 3.0 % | 3.3 % | 1.8 % | 6.5 % | 1.51 % |
| Cohere Transcribe 2.0 nano · PyTorch fp32, lotes de 4 ordenados por duración | 3.38 % | 2.6 % – 4.4 % | 2.4 % | 3.0 % | 3.3 % | 1.8 % | 6.5 % | 1.51 % |
| Cohere Transcribe 2.0 nano · PyTorch fp32, tramos fijos de 30 s sin detector de voz | 3.45 % | 2.7 % – 4.4 % | 3.0 % | 3.0 % | 3.7 % | 2.0 % | 5.6 % | 1.30 % |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF q4 + codificador q8 | 3.65 % | 2.8 % – 4.8 % | 2.7 % | 3.0 % | 3.4 % | 2.2 % | 6.9 % | 1.49 % |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF q8 | 3.69 % | 2.9 % – 4.8 % | 2.7 % | 3.3 % | 3.8 % | 1.8 % | 6.8 % | 1.66 % |
| Cohere Transcribe 2.0 nano · Rust + libtorch, ventanas de 5 min | 3.72 % | 2.9 % – 4.8 % | 3.0 % | 3.1 % | 3.8 % | 2.4 % | 6.2 % | 1.46 % |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF bf16 | 3.78 % | 3.0 % – 4.9 % | 3.0 % | 2.8 % | 4.8 % | 2.0 % | 6.3 % | 1.62 % |
| Cohere Transcribe 2.0 nano · Rust + libtorch, troceado propio | 3.79 % | 3.0 % – 4.9 % | 3.0 % | 3.1 % | 3.8 % | 2.4 % | 6.5 % | 1.47 % |
| Rumble 2 Flash · PyTorch fp32 | 4.07 % | 3.2 % – 5.4 % | 2.9 % | 2.8 % | 6.2 % | 2.4 % | 6.0 % | 1.56 % |
| Whisper large-v3-turbo · faster-whisper float32, lotes de 8, beam 1 | 4.19 % | 3.5 % – 5.2 % | 3.5 % | 3.9 % | 5.2 % | 2.6 % | 5.7 % | 1.71 % |
| Whisper large-v3-turbo · faster-whisper int8, secuencial, beam 1, sin texto previo | 4.38 % | 3.6 % – 5.5 % | 3.0 % | 4.3 % | 5.7 % | 2.4 % | 6.5 % | 1.74 % |
| Whisper large-v3-turbo · faster-whisper int8, lotes de 16, beam 1 | 4.41 % | 3.7 % – 5.5 % | 3.8 % | 4.4 % | 5.4 % | 2.6 % | 5.7 % | 1.82 % |
| Whisper large-v3-turbo · faster-whisper int8, lotes de 4, beam 1 | 4.41 % | 3.7 % – 5.5 % | 3.8 % | 4.4 % | 5.4 % | 2.6 % | 5.7 % | 1.82 % |
| Whisper large-v3-turbo · faster-whisper int8, lotes de 8, beam 1 | 4.41 % | 3.7 % – 5.5 % | 3.8 % | 4.4 % | 5.4 % | 2.6 % | 5.7 % | 1.82 % |
| Whisper large-v3 · faster-whisper int8, lotes de 8, beam 1 | 4.52 % | 3.4 % – 5.8 % | 3.0 % | 3.9 % | 4.2 % | 5.3 % | 6.2 % | 2.08 % |
| Parakeet-TDT 0.6B v3 · ONNX fp32 | 4.67 % | 3.7 % – 6.1 % | 3.8 % | 3.7 % | 6.1 % | 2.6 % | 7.1 % | 1.81 % |
| Whisper large-v3-turbo · faster-whisper int8, secuencial, beam 1 | 4.70 % | 3.7 % – 5.8 % | 3.0 % | 5.0 % | 5.2 % | 4.4 % | 5.9 % | 2.02 % |
| Whisper large-v3-turbo · OpenVINO int8 | 4.95 % | 3.6 % – 7.1 % | 3.5 % | 7.9 % | 4.9 % | 2.2 % | 6.2 % | 2.56 % |
| Whisper medium · faster-whisper int8, lotes de 8, beam 1 | 4.97 % | 4.1 % – 6.4 % | 3.3 % | 3.9 % | 7.7 % | 3.3 % | 6.6 % | 1.96 % |
| Canary 1B v2 · ONNX int8 | 5.10 % | 4.2 % – 6.4 % | 3.5 % | 5.7 % | 6.2 % | 3.1 % | 6.9 % | 1.97 % |
| Whisper large-v3 · faster-whisper int8, lotes de 4 | 5.18 % | 3.7 % – 6.6 % | 4.1 % | 5.0 % | 4.1 % | 6.6 % | 6.0 % | 2.86 % |
| Qwen3-ASR 0.6B · PyTorch fp32 | 5.55 % | 4.6 % – 6.7 % | 5.3 % | 5.0 % | 6.7 % | 4.8 % | 5.9 % | 2.03 % |
| Parakeet-TDT 0.6B v3 · ONNX int8 | 5.69 % | 4.7 % – 7.2 % | 3.3 % | 5.0 % | 7.8 % | 3.5 % | 8.8 % | 2.49 % |
| Whisper large-v3-turbo · faster-whisper int8 | 5.88 % | 3.8 % – 8.1 % | 3.0 % | 7.2 % | 4.4 % | 8.1 % | 6.6 % | 3.43 % |
| Whisper large-v3-turbo · faster-whisper int8, secuencial, beam 1, sin detector de voz | 5.97 % | 4.4 % – 8.1 % | 3.3 % | 8.3 % | 5.3 % | 2.6 % | 10.3 % | 3.18 % |
| Whisper large-v3-turbo · faster-whisper int8, lotes de 16 | 6.20 % | 4.0 % – 8.3 % | 3.7 % | 3.7 % | 5.3 % | 12.8 % | 5.6 % | 3.74 % |
| Whisper large-v3-turbo · faster-whisper int8, lotes de 8 | 6.20 % | 4.0 % – 8.3 % | 3.7 % | 3.7 % | 5.3 % | 12.8 % | 5.6 % | 3.74 % |
| Whisper medium · faster-whisper int8, lotes de 8 | 6.24 % | 4.7 % – 9.5 % | 3.2 % | 3.1 % | 15.7 % | 2.6 % | 6.5 % | 3.40 % |
| Whisper medium · faster-whisper int8, beam 1 | 6.98 % | 4.7 % – 9.4 % | 5.1 % | 4.3 % | 7.3 % | 11.5 % | 6.8 % | 4.06 % |
| Whisper medium · faster-whisper int8 (configuración de referencia) | 8.21 % | 5.7 % – 11.1 % | 4.1 % | 9.8 % | 7.3 % | 8.4 % | 11.5 % | 5.72 % |
| Whisper small · faster-whisper int8 | 9.08 % | 7.2 % – 11.8 % | 7.5 % | 12.4 % | 12.8 % | 5.3 % | 7.4 % | 4.30 % |
| Whisper large-v3-turbo · whisper.cpp q5_0 | 38.28 % | 11.2 % – 94.4 % | 3.0 % | 6.1 % | 4.5 % | 8.1 % | 169.6 % | 26.45 % |

Lo que muestra la tabla:

- Cohere Transcribe 2.0 nano tiene la media más baja, 3.38 %. Su intervalo, de 2.6 % a 4.4 %, se solapa con los de Rumble 2 Flash y con los de las mejores ejecuciones de Whisper large-v3 turbo, así que el estudio no puede distinguirlos solo por esta cifra. No se solapa con el intervalo de la configuración de referencia, de 5.7 % a 11.1 %.
- Las seis ejecuciones de Cohere Transcribe con PyTorch y Rust que cortan el audio por la voz dan las mismas cifras hasta el último dígito. Los lotes y la ordenación cambian la velocidad, no el texto.
- El inglés es el idioma en el que Cohere Transcribe comete más errores, un 6.5 %; el italiano, en el que menos, un 1.8 %.
- Algunas ejecuciones de Whisper con un beam de 5 fallan en un idioma: 12.8 % en italiano para large-v3 turbo en lotes, 15.7 % en francés para medium en lotes.
- Whisper large-v3 turbo con `whisper.cpp` a 5 bits escribe el mismo texto una y otra vez en inglés, donde llega al 169.6 %. Una WER por encima del 100 % significa que el modelo escribió más palabras erróneas que palabras tiene la transcripción.

### Tipos de error

La WER es la suma de tres tipos de error, cada uno como proporción de las palabras de la transcripción humana.

| Modelo y ajustes | WER | Sustituidas | Omitidas | Insertadas |
|---|---|---|---|---|
| Cohere Transcribe 2.0 nano · PyTorch fp32, lotes de 4 | 3.38 % | 2.60 % | 0.57 % | 0.22 % |
| Cohere Transcribe 2.0 nano · PyTorch fp32, sin lotes | 3.38 % | 2.60 % | 0.57 % | 0.22 % |
| Cohere Transcribe 2.0 nano · PyTorch fp32, lotes de 8 | 3.38 % | 2.60 % | 0.57 % | 0.22 % |
| Cohere Transcribe 2.0 nano · PyTorch fp32, lotes de 8 ordenados por duración | 3.38 % | 2.60 % | 0.57 % | 0.22 % |
| Cohere Transcribe 2.0 nano · Rust + libtorch, tramos de voz | 3.38 % | 2.60 % | 0.57 % | 0.22 % |
| Cohere Transcribe 2.0 nano · PyTorch fp32, lotes de 4 ordenados por duración | 3.38 % | 2.60 % | 0.57 % | 0.22 % |
| Cohere Transcribe 2.0 nano · PyTorch fp32, tramos fijos de 30 s sin detector de voz | 3.45 % | 2.89 % | 0.34 % | 0.23 % |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF q4 + codificador q8 | 3.65 % | 2.71 % | 0.64 % | 0.30 % |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF q8 | 3.69 % | 2.81 % | 0.63 % | 0.25 % |
| Cohere Transcribe 2.0 nano · Rust + libtorch, ventanas de 5 min | 3.72 % | 2.98 % | 0.47 % | 0.28 % |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF bf16 | 3.78 % | 2.91 % | 0.60 % | 0.27 % |
| Cohere Transcribe 2.0 nano · Rust + libtorch, troceado propio | 3.79 % | 3.01 % | 0.50 % | 0.28 % |
| Rumble 2 Flash · PyTorch fp32 | 4.07 % | 3.26 % | 0.48 % | 0.33 % |
| Whisper large-v3-turbo · faster-whisper float32, lotes de 8, beam 1 | 4.19 % | 3.24 % | 0.72 % | 0.22 % |
| Whisper large-v3-turbo · faster-whisper int8, secuencial, beam 1, sin texto previo | 4.38 % | 3.56 % | 0.52 % | 0.30 % |
| Whisper large-v3-turbo · faster-whisper int8, lotes de 16, beam 1 | 4.41 % | 3.41 % | 0.69 % | 0.32 % |
| Whisper large-v3-turbo · faster-whisper int8, lotes de 4, beam 1 | 4.41 % | 3.41 % | 0.69 % | 0.32 % |
| Whisper large-v3-turbo · faster-whisper int8, lotes de 8, beam 1 | 4.41 % | 3.41 % | 0.69 % | 0.32 % |
| Whisper large-v3 · faster-whisper int8, lotes de 8, beam 1 | 4.52 % | 3.09 % | 1.19 % | 0.25 % |
| Parakeet-TDT 0.6B v3 · ONNX fp32 | 4.67 % | 3.61 % | 0.57 % | 0.49 % |
| Whisper large-v3-turbo · faster-whisper int8, secuencial, beam 1 | 4.70 % | 3.39 % | 0.53 % | 0.77 % |
| Whisper large-v3-turbo · OpenVINO int8 | 4.95 % | 3.26 % | 1.51 % | 0.18 % |
| Whisper medium · faster-whisper int8, lotes de 8, beam 1 | 4.97 % | 3.96 % | 0.67 % | 0.34 % |
| Canary 1B v2 · ONNX int8 | 5.10 % | 3.88 % | 0.51 % | 0.71 % |
| Whisper large-v3 · faster-whisper int8, lotes de 4 | 5.18 % | 2.82 % | 2.18 % | 0.17 % |
| Qwen3-ASR 0.6B · PyTorch fp32 | 5.55 % | 4.39 % | 0.74 % | 0.42 % |
| Parakeet-TDT 0.6B v3 · ONNX int8 | 5.69 % | 4.04 % | 0.82 % | 0.82 % |
| Whisper large-v3-turbo · faster-whisper int8 | 5.88 % | 3.19 % | 1.68 % | 1.02 % |
| Whisper large-v3-turbo · faster-whisper int8, secuencial, beam 1, sin detector de voz | 5.97 % | 3.26 % | 1.35 % | 1.36 % |
| Whisper large-v3-turbo · faster-whisper int8, lotes de 16 | 6.20 % | 3.16 % | 2.79 % | 0.25 % |
| Whisper large-v3-turbo · faster-whisper int8, lotes de 8 | 6.20 % | 3.16 % | 2.79 % | 0.25 % |
| Whisper medium · faster-whisper int8, lotes de 8 | 6.24 % | 3.53 % | 2.41 % | 0.30 % |
| Whisper medium · faster-whisper int8, beam 1 | 6.98 % | 3.87 % | 2.61 % | 0.50 % |
| Whisper medium · faster-whisper int8 (configuración de referencia) | 8.21 % | 3.66 % | 4.20 % | 0.36 % |
| Whisper small · faster-whisper int8 | 9.08 % | 5.83 % | 2.69 % | 0.55 % |
| Whisper large-v3-turbo · whisper.cpp q5_0 | 38.28 % | 9.84 % | 2.07 % | 26.37 % |

La configuración de referencia omite el 4.20 % de las palabras: más de la mitad de sus errores son palabras que no escribe. Cohere Transcribe omite el 0.57 %.

## Frases omitidas

Una frase cuenta como omitida cuando falta en el texto del modelo al menos el 80 % de sus palabras. Las cinco grabaciones contienen 125 frases.

| Modelo y ajustes | Frases omitidas (de 125) | Español | Portugués | Francés | Italiano | Inglés |
|---|---|---|---|---|---|---|
| Cohere Transcribe 2.0 nano · PyTorch fp32, lotes de 4 | 0 | 0 | 0 | 0 | 0 | 0 |
| Cohere Transcribe 2.0 nano · PyTorch fp32, sin lotes | 0 | 0 | 0 | 0 | 0 | 0 |
| Cohere Transcribe 2.0 nano · PyTorch fp32, lotes de 8 | 0 | 0 | 0 | 0 | 0 | 0 |
| Cohere Transcribe 2.0 nano · PyTorch fp32, lotes de 8 ordenados por duración | 0 | 0 | 0 | 0 | 0 | 0 |
| Cohere Transcribe 2.0 nano · Rust + libtorch, tramos de voz | 0 | 0 | 0 | 0 | 0 | 0 |
| Cohere Transcribe 2.0 nano · PyTorch fp32, lotes de 4 ordenados por duración | 0 | 0 | 0 | 0 | 0 | 0 |
| Cohere Transcribe 2.0 nano · PyTorch fp32, tramos fijos de 30 s sin detector de voz | 0 | 0 | 0 | 0 | 0 | 0 |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF q4 + codificador q8 | 0 | 0 | 0 | 0 | 0 | 0 |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF q8 | 0 | 0 | 0 | 0 | 0 | 0 |
| Cohere Transcribe 2.0 nano · Rust + libtorch, ventanas de 5 min | 0 | 0 | 0 | 0 | 0 | 0 |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF bf16 | 0 | 0 | 0 | 0 | 0 | 0 |
| Cohere Transcribe 2.0 nano · Rust + libtorch, troceado propio | 0 | 0 | 0 | 0 | 0 | 0 |
| Rumble 2 Flash · PyTorch fp32 | 0 | 0 | 0 | 0 | 0 | 0 |
| Whisper large-v3-turbo · faster-whisper float32, lotes de 8, beam 1 | 0 | 0 | 0 | 0 | 0 | 0 |
| Whisper large-v3-turbo · faster-whisper int8, secuencial, beam 1, sin texto previo | 0 | 0 | 0 | 0 | 0 | 0 |
| Whisper large-v3-turbo · faster-whisper int8, lotes de 16, beam 1 | 0 | 0 | 0 | 0 | 0 | 0 |
| Whisper large-v3-turbo · faster-whisper int8, lotes de 4, beam 1 | 0 | 0 | 0 | 0 | 0 | 0 |
| Whisper large-v3-turbo · faster-whisper int8, lotes de 8, beam 1 | 0 | 0 | 0 | 0 | 0 | 0 |
| Whisper large-v3 · faster-whisper int8, lotes de 8, beam 1 | 0 | 0 | 0 | 0 | 0 | 0 |
| Parakeet-TDT 0.6B v3 · ONNX fp32 | 0 | 0 | 0 | 0 | 0 | 0 |
| Whisper large-v3-turbo · faster-whisper int8, secuencial, beam 1 | 0 | 0 | 0 | 0 | 0 | 0 |
| Whisper medium · faster-whisper int8, lotes de 8, beam 1 | 0 | 0 | 0 | 0 | 0 | 0 |
| Canary 1B v2 · ONNX int8 | 0 | 0 | 0 | 0 | 0 | 0 |
| Whisper large-v3 · faster-whisper int8, lotes de 4 | 0 | 0 | 0 | 0 | 0 | 0 |
| Qwen3-ASR 0.6B · PyTorch fp32 | 0 | 0 | 0 | 0 | 0 | 0 |
| Parakeet-TDT 0.6B v3 · ONNX int8 | 0 | 0 | 0 | 0 | 0 | 0 |
| Whisper large-v3-turbo · OpenVINO int8 | 1 | 0 | 1 | 0 | 0 | 0 |
| Whisper large-v3-turbo · faster-whisper int8 | 1 | 0 | 0 | 0 | 1 | 0 |
| Whisper large-v3-turbo · faster-whisper int8, secuencial, beam 1, sin detector de voz | 1 | 0 | 0 | 0 | 0 | 1 |
| Whisper medium · faster-whisper int8, beam 1 | 1 | 0 | 0 | 0 | 1 | 0 |
| Whisper large-v3-turbo · faster-whisper int8, lotes de 16 | 2 | 0 | 0 | 0 | 2 | 0 |
| Whisper large-v3-turbo · faster-whisper int8, lotes de 8 | 2 | 0 | 0 | 0 | 2 | 0 |
| Whisper small · faster-whisper int8 | 2 | 0 | 2 | 0 | 0 | 0 |
| Whisper medium · faster-whisper int8, lotes de 8 | 3 | 0 | 0 | 3 | 0 | 0 |
| Whisper medium · faster-whisper int8 (configuración de referencia) | 3 | 0 | 1 | 0 | 0 | 2 |
| Whisper large-v3-turbo · whisper.cpp q5_0 | 16 | 0 | 1 | 0 | 1 | 14 |

Ninguna ejecución de Cohere Transcribe, Parakeet, Canary, Rumble o Qwen3-ASR omitió una frase. Entre las ejecuciones de Whisper con `faster-whisper`, ninguna de las ejecuciones en lotes con un beam de 1 omitió frases, y las ejecuciones en lotes de large-v3 turbo y medium con un beam de 5 omitieron dos o tres.

## Puntuación y mayúsculas

Los subtítulos necesitan que los puntos, las comas y las mayúsculas estén en su sitio. El estudio midió ambas cosas como un *F1*, una cifra entre 0 y 100 % que combina las marcas colocadas mal y las marcas omitidas, contadas solo sobre las palabras que el modelo reconoció correctamente.

| Modelo y ajustes | F1 de puntuación | F1 de mayúsculas |
|---|---|---|
| Cohere Transcribe 2.0 nano · PyTorch fp32, tramos fijos de 30 s sin detector de voz | 80.4 % | 85.9 % |
| Whisper large-v3-turbo · faster-whisper int8 | 79.8 % | 86.3 % |
| Whisper large-v3-turbo · faster-whisper int8, secuencial, beam 1 | 79.7 % | 86.4 % |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF q8 | 78.5 % | 88.1 % |
| Whisper large-v3-turbo · whisper.cpp q5_0 | 78.3 % | 85.7 % |
| Cohere Transcribe 2.0 nano · PyTorch fp32, lotes de 4 | 77.8 % | 88.1 % |
| Cohere Transcribe 2.0 nano · PyTorch fp32, sin lotes | 77.8 % | 88.1 % |
| Cohere Transcribe 2.0 nano · PyTorch fp32, lotes de 8 | 77.8 % | 88.1 % |
| Cohere Transcribe 2.0 nano · PyTorch fp32, lotes de 8 ordenados por duración | 77.8 % | 88.1 % |
| Cohere Transcribe 2.0 nano · Rust + libtorch, tramos de voz | 77.8 % | 88.1 % |
| Cohere Transcribe 2.0 nano · PyTorch fp32, lotes de 4 ordenados por duración | 77.8 % | 88.1 % |
| Rumble 2 Flash · PyTorch fp32 | 77.7 % | 88.1 % |
| Cohere Transcribe 2.0 nano · Rust + libtorch, ventanas de 5 min | 77.6 % | 85.9 % |
| Whisper large-v3-turbo · faster-whisper int8, secuencial, beam 1, sin detector de voz | 77.6 % | 85.8 % |
| Cohere Transcribe 2.0 nano · Rust + libtorch, troceado propio | 77.5 % | 85.6 % |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF bf16 | 77.3 % | 88.1 % |
| Whisper medium · faster-whisper int8, beam 1 | 76.6 % | 84.8 % |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF q4 + codificador q8 | 76.5 % | 87.9 % |
| Whisper large-v3-turbo · faster-whisper int8, secuencial, beam 1, sin texto previo | 76.1 % | 86.8 % |
| Whisper large-v3-turbo · OpenVINO int8 | 75.6 % | 85.5 % |
| Whisper medium · faster-whisper int8, lotes de 8 | 75.5 % | 86.1 % |
| Whisper medium · faster-whisper int8, lotes de 8, beam 1 | 74.5 % | 85.6 % |
| Canary 1B v2 · ONNX int8 | 74.4 % | 84.0 % |
| Parakeet-TDT 0.6B v3 · ONNX int8 | 74.0 % | 83.0 % |
| Whisper small · faster-whisper int8 | 73.5 % | 85.8 % |
| Parakeet-TDT 0.6B v3 · ONNX fp32 | 73.5 % | 83.6 % |
| Whisper large-v3-turbo · faster-whisper float32, lotes de 8, beam 1 | 73.5 % | 81.6 % |
| Whisper medium · faster-whisper int8 (configuración de referencia) | 73.4 % | 86.2 % |
| Whisper large-v3-turbo · faster-whisper int8, lotes de 16 | 73.0 % | 79.6 % |
| Whisper large-v3-turbo · faster-whisper int8, lotes de 8 | 73.0 % | 79.6 % |
| Whisper large-v3-turbo · faster-whisper int8, lotes de 16, beam 1 | 72.8 % | 81.2 % |
| Whisper large-v3-turbo · faster-whisper int8, lotes de 4, beam 1 | 72.8 % | 81.2 % |
| Whisper large-v3-turbo · faster-whisper int8, lotes de 8, beam 1 | 72.8 % | 81.2 % |
| Qwen3-ASR 0.6B · PyTorch fp32 | 71.7 % | 83.9 % |
| Whisper large-v3 · faster-whisper int8, lotes de 8, beam 1 | 69.8 % | 77.8 % |
| Whisper large-v3 · faster-whisper int8, lotes de 4 | 69.8 % | 76.2 % |

Aquí los modelos difieren menos que en la WER: la puntuación va del 69.8 % al 80.4 %. Cohere Transcribe llega al 77.8 % en puntuación y al 88.1 % en mayúsculas; Whisper large-v3 es el último en ambas.

## Ruido, música y otras voces

Doce de las ejecuciones transcribieron además una grabación limpia en español y tres copias de ella con ruido, música o un murmullo de otras voces (*babble*) añadidos 10 dB por debajo del habla. Las cifras son la WER de cada copia.

| Modelo y ajustes | Limpio | Ruido 10 dB | Música 10 dB | Murmullo 10 dB |
|---|---|---|---|---|
| Cohere Transcribe 2.0 nano · PyTorch fp32, lotes de 4 | 3.0 % | 3.0 % | 2.3 % | 4.4 % |
| Cohere Transcribe 2.0 nano · PyTorch fp32, lotes de 8 ordenados por duración | 3.0 % | 3.0 % | 2.3 % | 4.4 % |
| Cohere Transcribe 2.0 nano · Rust + libtorch, tramos de voz | 3.0 % | 3.0 % | 2.3 % | 4.4 % |
| Cohere Transcribe 2.0 nano · PyTorch fp32, lotes de 4 ordenados por duración | 3.0 % | 3.0 % | 2.3 % | 4.4 % |
| Cohere Transcribe 2.0 nano · PyTorch fp32, tramos fijos de 30 s sin detector de voz | 2.4 % | 2.6 % | 2.3 % | 3.1 % |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF q4 + codificador q8 | 2.6 % | 2.8 % | 2.3 % | 4.4 % |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF q8 | 3.2 % | 2.3 % | 2.2 % | 4.8 % |
| Cohere Transcribe 2.0 nano · Rust + libtorch, ventanas de 5 min | 2.4 % | 2.4 % | 2.2 % | 3.1 % |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF bf16 | 3.0 % | 3.3 % | 2.6 % | 4.2 % |
| Cohere Transcribe 2.0 nano · Rust + libtorch, troceado propio | 2.4 % | 2.3 % | 2.2 % | 3.1 % |
| Whisper large-v3-turbo · faster-whisper int8, lotes de 8, beam 1 | 2.1 % | 1.9 % | 1.8 % | 1.8 % |
| Parakeet-TDT 0.6B v3 · ONNX fp32 | 3.3 % | 9.4 % | 6.8 % | 4.8 % |

- Whisper large-v3 turbo es el más robusto: entre el 1.8 % y el 2.1 % en las cuatro copias.
- Cohere Transcribe se mantiene en el 3.0 % con ruido y sube al 4.4 % con otras voces.
- Parakeet pasa del 3.3 % sin alteraciones al 9.4 % con ruido.

Estas cifras corresponden solo al español. No son comparables con las medias de los cinco idiomas anteriores.

## Texto donde nadie habla

Un modelo puede escribir palabras durante un silencio, música o aplausos. El estudio las contó en una grabación de diez minutos que tiene 2 minutos 55 segundos sin habla, y contó los *bucles de repetición*: lugares en los que las mismas cuatro palabras seguidas aparecen tres veces.

| Modelo y ajustes | Palabras inventadas en el fragmento | Bucles de repetición |
|---|---|---|
| Cohere Transcribe 2.0 nano · PyTorch fp32, lotes de 4 | 0 | 0 |
| Cohere Transcribe 2.0 nano · PyTorch fp32, lotes de 8 ordenados por duración | 0 | 0 |
| Cohere Transcribe 2.0 nano · Rust + libtorch, tramos de voz | 0 | 0 |
| Cohere Transcribe 2.0 nano · PyTorch fp32, lotes de 4 ordenados por duración | 0 | 0 |
| Cohere Transcribe 2.0 nano · PyTorch fp32, tramos fijos de 30 s sin detector de voz | 0 | 0 |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF q4 + codificador q8 | 0 | 0 |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF q8 | 0 | 0 |
| Cohere Transcribe 2.0 nano · Rust + libtorch, ventanas de 5 min | 0 | 0 |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF bf16 | 0 | 0 |
| Cohere Transcribe 2.0 nano · Rust + libtorch, troceado propio | 0 | 0 |
| Whisper large-v3-turbo · faster-whisper int8, lotes de 8, beam 1 | 0 | 0 |
| Parakeet-TDT 0.6B v3 · ONNX fp32 | 2 | 0 |

Solo Parakeet escribió palabras donde nadie habla, dos en toda la grabación.

## Exactitud de los tiempos

Un subtítulo debe aparecer cuando empieza la frase. El estudio comparó, para cada inicio de subtítulo de la referencia, el tiempo que el modelo da a la misma palabra, sobre la misma grabación de diez minutos. La tabla da la distancia típica (mediana), la distancia que no superan nueve de cada diez inicios (percentil 90), la parte de la distancia que es constante y lo que queda una vez eliminada esa parte constante.

| Modelo y ajustes | Mediana | Percentil 90 | Desfase constante | Percentil 90 sin el desfase |
|---|---|---|---|---|
| Whisper large-v3-turbo · faster-whisper int8, lotes de 8, beam 1 | 110 ms | 327 ms | +66 ms | 270 ms |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF bf16 | 271 ms | 551 ms | +238 ms | 473 ms |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF q4 + codificador q8 | 280 ms | 541 ms | +238 ms | 421 ms |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF q8 | 280 ms | 543 ms | +238 ms | 430 ms |
| Parakeet-TDT 0.6B v3 · ONNX fp32 | 389 ms | 550 ms | +389 ms | 214 ms |
| Cohere Transcribe 2.0 nano · PyTorch fp32, lotes de 8 ordenados por duración | 446 ms | 609 ms | +446 ms | 185 ms |
| Cohere Transcribe 2.0 nano · Rust + libtorch, tramos de voz | 446 ms | 609 ms | +446 ms | 185 ms |
| Cohere Transcribe 2.0 nano · PyTorch fp32, lotes de 4 ordenados por duración | 446 ms | 609 ms | +446 ms | 185 ms |
| Cohere Transcribe 2.0 nano · PyTorch fp32, tramos fijos de 30 s sin detector de voz | 451 ms | 605 ms | +451 ms | 184 ms |
| Cohere Transcribe 2.0 nano · Rust + libtorch, troceado propio | 451 ms | 605 ms | +451 ms | 184 ms |
| Cohere Transcribe 2.0 nano · Rust + libtorch, ventanas de 5 min | 451 ms | 605 ms | +451 ms | 184 ms |
| Cohere Transcribe 2.0 nano · PyTorch fp32, lotes de 4 | 452 ms | 609 ms | +452 ms | 184 ms |

- Whisper large-v3 turbo es el más próximo sin ninguna corrección: 110 ms de mediana.
- Cohere Transcribe llega 446 ms tarde, y casi todo ese retraso es un desfase constante. Una vez eliminado ese desfase, nueve de cada diez inicios quedan dentro de 185 ms, una de las mejores cifras de la tabla.
- Por eso el servicio toma los tiempos de palabra del modelo y empieza cada segmento 0.4 segundos antes de su primera palabra.
- Las ejecuciones con llama.cpp no dan tiempos de palabra, así que sus tiempos son los peores una vez corregidos.

## Velocidad y memoria

La velocidad se escribe `×`: horas de audio transcritas por hora de reloj, con una transcripción en 8 hilos. *Núcleos usados* es el tiempo de procesador dividido entre el tiempo de reloj. *Memoria máxima* es la mayor memoria residente del proceso, muestreada cada 0.2 segundos; la columna en GB es la columna en MB dividida entre 1024. *Carga del modelo* es el tiempo que tarda en cargarse el modelo, que no forma parte de la velocidad.

| Modelo y ajustes | Velocidad | Minutos por hora de audio | Núcleos usados | Memoria máxima | Memoria máxima (MB) | Carga del modelo |
|---|---|---|---|---|---|---|
| Cohere Transcribe 2.0 nano · Rust + libtorch, ventanas de 5 min | 40.1× | 1.5 | 7.9 | 4.3 GB | 4439 | 0.9 s |
| Cohere Transcribe 2.0 nano · Rust + libtorch, troceado propio | 38.1× | 1.6 | 8.0 | 4.4 GB | 4536 | 0.9 s |
| Cohere Transcribe 2.0 nano · PyTorch fp32, lotes de 8 ordenados por duración | 33.3× | 1.8 | 7.7 | 4.6 GB | 4711 | 3.2 s |
| Cohere Transcribe 2.0 nano · PyTorch fp32, lotes de 4 ordenados por duración | 31.8× | 1.9 | 7.7 | 4.2 GB | 4252 | 3.7 s |
| Cohere Transcribe 2.0 nano · PyTorch fp32, tramos fijos de 30 s sin detector de voz | 31.2× | 1.9 | 7.9 | 4.9 GB | 4978 | 3.2 s |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF q4 + codificador q8 | 28.8× | 2.1 | 7.8 | 1.6 GB | 1595 | 0.8 s |
| Parakeet-TDT 0.6B v3 · ONNX int8 | 27.7× | 2.2 | 10.8 | 2.6 GB | 2685 | 1.7 s |
| Cohere Transcribe 2.0 nano · PyTorch fp32, lotes de 8 | 23.7× | 2.5 | 7.7 | 4.8 GB | 4950 | 3.4 s |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF q8 | 22.6× | 2.7 | 7.8 | 1.6 GB | 1604 | 0.6 s |
| Cohere Transcribe 2.0 nano · PyTorch fp32, lotes de 4 | 22.3× | 2.7 | 7.8 | 3.9 GB | 3998 | 4.1 s |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF bf16 | 22.2× | 2.7 | 7.8 | 1.9 GB | 1993 | 0.9 s |
| Parakeet-TDT 0.6B v3 · ONNX fp32 | 19.7× | 3.0 | 10.3 | 3.4 GB | 3522 | 12.6 s |
| Cohere Transcribe 2.0 nano · Rust + libtorch, tramos de voz | 18.4× | 3.3 | 7.8 | 3.9 GB | 3970 | 0.9 s |
| Cohere Transcribe 2.0 nano · PyTorch fp32, sin lotes | 15.5× | 3.9 | 7.9 | 3.6 GB | 3648 | 3.2 s |
| Whisper small · faster-whisper int8 | 13.9× | 4.3 | 7.9 | 1.4 GB | 1437 | 1.8 s |
| Rumble 2 Flash · PyTorch fp32 | 11.3× | 5.3 | 7.8 | 4.1 GB | 4244 | 3.3 s |
| Whisper medium · faster-whisper int8, lotes de 8, beam 1 | 10.4× | 5.7 | 7.7 | 4.5 GB | 4650 | 3.0 s |
| Whisper large-v3-turbo · faster-whisper int8, lotes de 8 | 10.1× | 6.0 | 7.6 | 4.0 GB | 4104 | 2.9 s |
| Whisper large-v3-turbo · faster-whisper int8, lotes de 8, beam 1 | 10.0× | 6.0 | 7.5 | 3.9 GB | 3968 | 2.1 s |
| Whisper large-v3-turbo · faster-whisper int8, lotes de 4, beam 1 | 10.0× | 6.0 | 7.7 | 2.9 GB | 2978 | 2.3 s |
| Whisper large-v3-turbo · faster-whisper int8, lotes de 16, beam 1 | 9.7× | 6.2 | 7.4 | 4.3 GB | 4432 | 2.5 s |
| Whisper large-v3-turbo · faster-whisper int8, lotes de 16 | 8.8× | 6.8 | 7.4 | 4.5 GB | 4627 | 4.2 s |
| Whisper large-v3-turbo · OpenVINO int8 | 8.2× | 7.3 | 6.4 | 2.7 GB | 2759 | 4.7 s |
| Canary 1B v2 · ONNX int8 | 8.0× | 7.5 | 9.1 | 3.6 GB | 3733 | 2.1 s |
| Whisper medium · faster-whisper int8, lotes de 8 | 7.2× | 8.4 | 7.7 | 6.4 GB | 6505 | 2.9 s |
| Whisper medium · faster-whisper int8, beam 1 | 7.0× | 8.5 | 7.9 | 3.6 GB | 3733 | 2.7 s |
| Whisper large-v3-turbo · faster-whisper int8, secuencial, beam 1, sin texto previo | 6.3× | 9.5 | 7.4 | 2.4 GB | 2434 | 2.3 s |
| Whisper large-v3 · faster-whisper int8, lotes de 8, beam 1 | 5.6× | 10.6 | 7.5 | 7.7 GB | 7889 | 4.8 s |
| Qwen3-ASR 0.6B · PyTorch fp32 | 5.3× | 11.2 | 7.8 | 5.2 GB | 5363 | 4.5 s |
| Whisper large-v3-turbo · faster-whisper int8 | 5.0× | 12.1 | 7.7 | 2.5 GB | 2554 | 3.2 s |
| Whisper large-v3-turbo · faster-whisper int8, secuencial, beam 1 | 4.8× | 12.4 | 7.4 | 2.5 GB | 2560 | 3.7 s |
| Whisper medium · faster-whisper int8 (configuración de referencia) | 4.5× | 13.3 | 7.9 | 3.6 GB | 3735 | 3.4 s |
| Whisper large-v3-turbo · faster-whisper float32, lotes de 8, beam 1 | 4.5× | 13.4 | 7.5 | 6.3 GB | 6422 | 3.6 s |
| Whisper large-v3 · faster-whisper int8, lotes de 4 | 4.3× | 13.8 | 7.7 | 6.7 GB | 6860 | 5.7 s |
| Whisper large-v3-turbo · faster-whisper int8, secuencial, beam 1, sin detector de voz | 3.7× | 16.2 | 7.3 | 2.5 GB | 2568 | 2.1 s |
| Whisper large-v3-turbo · whisper.cpp q5_0 | 2.5× | 23.6 | 8.0 | 1.4 GB | 1394 | 0.5 s |
| Qwen3-ASR 1.7B · PyTorch bf16 | 1.0× | 61.4 | 7.7 | 4.9 GB | 5012 | 4.3 s |
| Cohere Transcribe 2.0 (2B) · PyTorch bf16 | 0.9× | 67.8 | 5.4 | 4.9 GB | 5062 | 5.6 s |
| Granite Speech 5.0 2B · PyTorch bf16 (sin italiano oficial) | 0.3× | 197.0 | 3.2 | 4.7 GB | 4804 | 4.0 s |

- La configuración de referencia necesita 13.3 minutos para una hora de audio. Cohere Transcribe en lotes ordenados de 4 necesita 1.9.
- Con una transcripción, solo el entorno de Rust es más rápido que PyTorch con ordenación; véase [Otros entornos para Cohere Transcribe](#otros-entornos-para-cohere-transcribe).
- Whisper large-v3 en lotes de 8 alcanza un máximo de 7.7 GB, al borde del límite de 8 GB del contenedor.
- La velocidad con una transcripción no lo explica todo. [Lotes y paralelismo](page:studies/batching-and-parallelism) muestra qué ocurre con varias a la vez.

## Puntuación global

Para ordenar las ejecuciones en una sola lista, el estudio dio a cada una una puntuación sobre 100 compuesta de seis partes.

| Parte | Puntos | Cómo se puntúa |
|---|---|---|
| Exactitud | 45 | A partir de la WER media: ningún punto con un 15 %, todos con un 3 % |
| Velocidad | 20 | A partir de la velocidad con una transcripción, en escala logarítmica: ningún punto a 2×, todos a 30× |
| Ruido | 10 | A partir de la WER media de las grabaciones con ruido |
| Puntuación | 10 | A partir del F1 de puntuación: ningún punto con un 40 %, todos con un 90 % |
| Texto inventado | 10 | Todos los puntos cuando no se inventa ninguna palabra |
| Memoria | 5 | A partir de la memoria máxima: ningún punto en el límite de 8 GB |

Una ejecución que supera el límite de memoria, o que no tiene WER para los cinco idiomas, no recibe puntuación. Eso deja fuera los tres modelos detenidos en la prueba previa.

| Modelo y ajustes | Total (de 100) | Exactitud (de 45) | Velocidad (de 20) | Ruido (de 10) | Puntuación (de 10) | Texto inventado (de 10) | Memoria (de 5) |
|---|---|---|---|---|---|---|---|
| Cohere Transcribe 2.0 nano · llama.cpp GGUF q4 + codificador q8 | 94.5 | 42.6 | 19.7 | 10.0 | 7.3 | 10.0 | 4.9 |
| Cohere Transcribe 2.0 nano · PyTorch fp32, lotes de 4 ordenados por duración | 94.1 | 43.6 | 20.0 | 10.0 | 7.6 | 10.0 | 2.9 |
| Cohere Transcribe 2.0 nano · PyTorch fp32, tramos fijos de 30 s sin detector de voz | 93.8 | 43.3 | 20.0 | 10.0 | 8.1 | 10.0 | 2.4 |
| Cohere Transcribe 2.0 nano · PyTorch fp32, lotes de 8 ordenados por duración | 93.7 | 43.6 | 20.0 | 10.0 | 7.6 | 10.0 | 2.6 |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF q8 | 92.9 | 42.4 | 17.9 | 10.0 | 7.7 | 10.0 | 4.9 |
| Cohere Transcribe 2.0 nano · Rust + libtorch, ventanas de 5 min | 92.6 | 42.3 | 20.0 | 10.0 | 7.5 | 10.0 | 2.8 |
| Cohere Transcribe 2.0 nano · Rust + libtorch, troceado propio | 92.3 | 42.1 | 20.0 | 10.0 | 7.5 | 10.0 | 2.7 |
| Cohere Transcribe 2.0 nano · PyTorch fp32, lotes de 4 | 92.1 | 43.6 | 17.8 | 10.0 | 7.6 | 10.0 | 3.1 |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF bf16 | 92.0 | 42.1 | 17.8 | 10.0 | 7.5 | 10.0 | 4.6 |
| Cohere Transcribe 2.0 nano · PyTorch fp32, lotes de 8 | 91.5 | 43.6 | 18.3 | 9.7 | 7.6 | 10.0 | 2.4 |
| Cohere Transcribe 2.0 nano · Rust + libtorch, tramos de voz | 90.7 | 43.6 | 16.4 | 10.0 | 7.6 | 10.0 | 3.2 |
| Cohere Transcribe 2.0 nano · PyTorch fp32, sin lotes | 89.3 | 43.6 | 15.1 | 9.7 | 7.6 | 10.0 | 3.4 |
| Parakeet-TDT 0.6B v3 · ONNX fp32 | 83.5 | 38.7 | 16.9 | 9.0 | 6.7 | 8.7 | 3.5 |
| Rumble 2 Flash · PyTorch fp32 | 83.4 | 41.0 | 12.8 | 9.1 | 7.5 | 10.0 | 2.9 |
| Parakeet-TDT 0.6B v3 · ONNX int8 | 83.0 | 34.9 | 19.4 | 7.8 | 6.8 | 10.0 | 4.1 |
| Whisper large-v3-turbo · faster-whisper int8, lotes de 8, beam 1 | 81.3 | 39.7 | 11.9 | 10.0 | 6.6 | 10.0 | 3.2 |
| Whisper large-v3-turbo · faster-whisper int8, lotes de 4, beam 1 | 80.8 | 39.7 | 11.9 | 8.8 | 6.6 | 10.0 | 3.9 |
| Whisper large-v3-turbo · faster-whisper int8, lotes de 16, beam 1 | 79.5 | 39.7 | 11.6 | 8.8 | 6.6 | 10.0 | 2.8 |
| Whisper large-v3-turbo · faster-whisper int8, secuencial, beam 1, sin texto previo | 78.7 | 39.8 | 8.5 | 8.9 | 7.2 | 10.0 | 4.3 |
| Whisper medium · faster-whisper int8, lotes de 8, beam 1 | 77.7 | 37.6 | 12.2 | 8.4 | 6.9 | 10.0 | 2.6 |
| Whisper large-v3-turbo · OpenVINO int8 | 77.6 | 37.7 | 10.4 | 8.4 | 7.1 | 10.0 | 4.1 |
| Whisper large-v3-turbo · faster-whisper int8, secuencial, beam 1 | 75.9 | 38.6 | 6.5 | 8.6 | 7.9 | 10.0 | 4.2 |
| Canary 1B v2 · ONNX int8 | 75.8 | 37.1 | 10.2 | 8.3 | 6.9 | 10.0 | 3.3 |
| Whisper large-v3-turbo · faster-whisper float32, lotes de 8, beam 1 | 73.5 | 40.6 | 6.0 | 9.0 | 6.7 | 10.0 | 1.3 |
| Whisper large-v3-turbo · faster-whisper int8, lotes de 8 | 71.9 | 33.0 | 11.9 | 7.3 | 6.6 | 10.0 | 3.1 |
| Whisper large-v3 · faster-whisper int8, lotes de 8, beam 1 | 71.9 | 39.3 | 7.7 | 8.7 | 6.0 | 10.0 | 0.2 |
| Whisper large-v3-turbo · faster-whisper int8 | 70.7 | 34.2 | 6.7 | 7.6 | 8.0 | 10.0 | 4.2 |
| Whisper large-v3-turbo · faster-whisper int8, lotes de 16 | 70.5 | 33.0 | 10.9 | 7.3 | 6.6 | 10.0 | 2.7 |
| Qwen3-ASR 0.6B · PyTorch fp32 | 69.0 | 35.4 | 7.2 | 7.9 | 6.3 | 10.0 | 2.1 |
| Whisper medium · faster-whisper int8, lotes de 8 | 67.9 | 32.8 | 9.4 | 7.3 | 7.1 | 10.0 | 1.3 |
| Whisper large-v3 · faster-whisper int8, lotes de 4 | 67.7 | 36.8 | 5.7 | 8.2 | 6.0 | 10.0 | 1.0 |
| Whisper large-v3-turbo · faster-whisper int8, secuencial, beam 1, sin detector de voz | 67.6 | 33.8 | 4.6 | 7.5 | 7.5 | 10.0 | 4.2 |
| Whisper medium · faster-whisper int8, beam 1 | 66.7 | 30.1 | 9.3 | 6.7 | 7.3 | 10.0 | 3.3 |
| Whisper small · faster-whisper int8 | 63.2 | 22.2 | 14.3 | 4.9 | 6.7 | 10.0 | 5.0 |
| Whisper medium · faster-whisper int8 (configuración de referencia) | 57.1 | 25.4 | 6.0 | 5.7 | 6.7 | 10.0 | 3.3 |
| Whisper large-v3-turbo · whisper.cpp q5_0 | 24.4 | 0.0 | 1.8 | 0.0 | 7.7 | 10.0 | 5.0 |

Las doce ejecuciones de Cohere Transcribe ocupan los doce primeros puestos. La configuración de referencia es la penúltima.

## Qué cambian los ajustes de Whisper

El estudio ejecutó Whisper large-v3 turbo y Whisper medium con varios ajustes. Las cifras están en las tablas anteriores; esto es lo que muestran.

| Ajuste | Efecto medido |
|---|---|
| Beam de 1 en lugar de 5 | Menos errores y ninguna frase omitida. Large-v3 turbo en lotes de 8: 4.41 % frente a 6.20 %. Medium en lotes de 8: 4.97 % frente a 6.24 %. Medium con un tramo cada vez: 6.98 % frente a 8.21 % |
| Lotes en lugar de un tramo cada vez | Aproximadamente el doble de velocidad con un beam de 1. Large-v3 turbo: 10.0× frente a 4.8×. Medium: 10.4× frente a 7.0×. Más memoria: 3.9 GB frente a 2.5 GB en large-v3 turbo |
| Tamaño del lote | Los lotes de 4, 8 y 16 dan la misma WER, 4.41 %, a 10.0×, 10.0× y 9.7×. La memoria crece: 2.9 GB, 3.9 GB y 4.3 GB |
| Sin texto previo | Con un tramo cada vez, large-v3 turbo: 4.38 % frente a 4.70 %, y 6.3× frente a 4.8× |
| Sin detector de voz | Más errores y más lento: 5.97 % a 3.7×, con una frase omitida |
| Pesos de 32 bits en lugar de int8 | Algunos errores menos, 4.19 % frente a 4.41 %, a menos de la mitad de velocidad, 4.5×, y con 6.3 GB en lugar de 3.9 GB |
| OpenVINO en lugar de `faster-whisper` | 4.95 % a 8.2× con 2.7 GB, y una frase omitida |
| `whisper.cpp` a 5 bits | 38.28 %: el modelo repite texto en inglés. 16 frases omitidas |

El motor del servicio ejecuta los modelos Whisper de la forma que mejor resultado dio aquí: `faster-whisper`, int8, un beam de 1 y las regiones en lotes.

## Modelos detenidos en la prueba previa

Tres modelos de unos dos mil millones de parámetros fueron más lentos que 1.5 veces el tiempo real en el extracto de dos minutos y no se siguieron midiendo. No tienen WER.

| Modelo | Pesos | Velocidad en la prueba previa | Minutos por hora de audio | Memoria máxima | Nota |
|---|---|---|---|---|---|
| Cohere Transcribe 2.0, el modelo grande (2,000 millones de parámetros) | bf16 | 0.9× (0.88) | 67.8 | 4.9 GB | |
| Qwen3-ASR 1.7B (2,038 millones de parámetros) | bf16 | 1.0× (0.98) | 61.4 | 4.9 GB | |
| Granite Speech 5.0 2B (2,313 millones de parámetros) | bf16 | 0.3× | 197.0 | 4.7 GB | No incluye el italiano entre sus idiomas |

A esas velocidades, una hora de audio ocupa una hora de máquina o más.

## Modelos y ajustes no medidos

### Variantes más lentas

Son variantes más lentas de modelos que sí se midieron. No se ejecutaron: una variante más lenta de un modelo ya medido no cambia el orden de los resultados.

| Modelo | Entorno de ejecución y ajustes |
|---|---|
| Whisper medium, Whisper large-v3 | OpenVINO, int8 |
| Whisper medium | `whisper.cpp`, 5 bits |
| Whisper medium, Whisper large-v3 turbo | La biblioteca original `openai-whisper`, pesos de 32 bits |
| Whisper medium | `faster-whisper`, pesos de 32 bits |
| Whisper large-v3 | `faster-whisper`, un tramo cada vez, beam 5 |

### Excluidos

Estos modelos se examinaron y no se ejecutaron, por el motivo indicado.

| Modelo | Motivo |
|---|---|
| Granite Speech 5.0 TurboCTC 470M | Solo inglés |
| Granite Speech 4.1 2B | Los mismos idiomas que Granite Speech 5.0 2B: inglés, francés, alemán, español, portugués y japonés. El italiano solo como idioma de destino de una traducción |
| SOV-Transcribe-1 (26,000 millones de parámetros), Nemotron 3.5 Transcribe (30,000 millones) | No caben en 12 GB |
| Voxtral Mini Transcribe 2 | Solo se ofrece como servicio en la nube |
| Voxtral Mini 3B, Voxtral 4B Realtime | Demasiado grandes para el límite de 8 GB sin tarjeta gráfica |
| Whistle | Sin portugués |
| Distil-Whisper, Moonshine, Kyutai STT, SenseVoice | Ninguno de sus modelos cubre por sí solo los cinco idiomas |
| MMS, wav2vec 2.0, Vosk | No escriben puntuación ni mayúsculas, que los subtítulos necesitan |
| SeamlessM4T | Su licencia no permite el uso comercial |
| GigaAM Multilingual, GigaAM Multilingual Large | Una prueba en español devolvió texto mezclado con letras cirílicas |
| Fluid Speech Pro, Parakeet Ultra, Parakeet Redux, Nemotron 3.5 ASR Streaming 0.6B | En ese momento no se había verificado ninguna forma de ejecutarlos en un procesador |
| Los modelos de dos mil millones de parámetros en GGUF | Necesitan un programa compilado por un tercero que no se ejecutó. Los mismos modelos se probaron con PyTorch |

## Otros entornos para Cohere Transcribe

El modelo que quedó primero se ejecutó también con dos entornos que no usan Python, para ver si eran más rápidos o más ligeros: un programa en Rust sobre la biblioteca libtorch (`cohere_transcribe_rs`, versión 2.0.1) y llama.cpp con el modelo convertido a su formato GGUF. Ambos se compilaron a partir de su código fuente y se ejecutaron dentro de los mismos límites de 20 núcleos y 8 GB.

### Calidad de cada variante

La tabla repite la WER de las diez variantes con las cifras por idioma, las tres grabaciones con ruido en español, el texto inventado y la puntuación.

| Variante | WER (media) | Español | Portugués | Francés | Italiano | Inglés | Ruido 10 dB | Música 10 dB | Murmullo 10 dB | Texto inventado | F1 de puntuación |
|---|---|---|---|---|---|---|---|---|---|---|---|
| PyTorch fp32, lotes de 4 ordenados por duración | 3.38 % | 2.4 % | 3.0 % | 3.3 % | 1.8 % | 6.5 % | 3.0 % | 2.3 % | 4.4 % | 0.0 palabras/min | 77.8 % |
| PyTorch fp32, lotes de 4 | 3.38 % | 2.4 % | 3.0 % | 3.3 % | 1.8 % | 6.5 % | 3.0 % | 2.3 % | 4.4 % | 0.0 palabras/min | 77.8 % |
| PyTorch fp32, lotes de 8 ordenados por duración | 3.38 % | 2.4 % | 3.0 % | 3.3 % | 1.8 % | 6.5 % | 3.0 % | 2.3 % | 4.4 % | 0.0 palabras/min | 77.8 % |
| Rust + libtorch, tramos de voz | 3.38 % | 2.4 % | 3.0 % | 3.3 % | 1.8 % | 6.5 % | 3.0 % | 2.3 % | 4.4 % | 0.0 palabras/min | 77.8 % |
| PyTorch fp32, tramos fijos de 30 s sin detector de voz | 3.45 % | 3.0 % | 3.0 % | 3.7 % | 2.0 % | 5.6 % | 2.6 % | 2.3 % | 3.1 % | 0.0 palabras/min | 80.4 % |
| llama.cpp GGUF q4 + codificador q8 | 3.65 % | 2.7 % | 3.0 % | 3.4 % | 2.2 % | 6.9 % | 2.8 % | 2.3 % | 4.4 % | 0.0 palabras/min | 76.5 % |
| llama.cpp GGUF q8 | 3.69 % | 2.7 % | 3.3 % | 3.8 % | 1.8 % | 6.8 % | 2.3 % | 2.2 % | 4.8 % | 0.0 palabras/min | 78.5 % |
| Rust + libtorch, ventanas de 5 min | 3.72 % | 3.0 % | 3.1 % | 3.8 % | 2.4 % | 6.2 % | 2.4 % | 2.2 % | 3.1 % | 0.0 palabras/min | 77.6 % |
| llama.cpp GGUF bf16 | 3.78 % | 3.0 % | 2.8 % | 4.8 % | 2.0 % | 6.3 % | 3.3 % | 2.6 % | 4.2 % | 0.0 palabras/min | 77.3 % |
| Rust + libtorch, troceado propio | 3.79 % | 3.0 % | 3.1 % | 3.8 % | 2.4 % | 6.5 % | 2.3 % | 2.2 % | 3.1 % | 0.0 palabras/min | 77.5 % |

El entorno de Rust con el mismo corte por la voz escribe el mismo texto que PyTorch. Las variantes de llama.cpp se quedan entre el 3.65 % y el 3.78 %, dentro del intervalo del resultado de PyTorch.

### Comparación

En esta tabla, la *prueba de carga* es la cola de las diez grabaciones reales, unas 4.3 horas de audio, que se describe en [Lotes y paralelismo](page:studies/batching-and-parallelism#la-prueba-de-carga).

| | PyTorch | Rust + libtorch | llama.cpp con GGUF |
|---|---|---|---|
| Memoria con una transcripción | 3.9 GB en lotes de 4; 4.2 GB en lotes ordenados de 4 | 3.2 GB por la copia del modelo que tiene cada proceso; 4.9 GB en la prueba de carga con un proceso de 8 hilos | 1.6 GB (1.0 GB a 8 bits y 1.4 GB en bf16 en las ejecuciones con varias a la vez) |
| Velocidad, una transcripción, 8 hilos | 31.8× con ordenación | 40.1× con ventanas de 5 minutos, 38.1× con su troceado propio, 18.4× con tramos de voz | 28.8× a 4 bits, 22.6× a 8 bits, 22.2× en bf16 |
| Velocidad en la prueba de carga | 38.8× con 3 transcripciones de 6 hilos, 5.0 GB | 25.8× con un proceso de 8 hilos, 4.9 GB; 20.4× con 20 hilos | 24.8× con 5 procesos de 4 hilos, 6.7 GB |
| Varias a la vez | Varias transcripciones en un proceso, con una sola copia del modelo | Un proceso por transcripción. Tres no caben en 8 GB. Dos (47× con ventanas de 5 minutos, 6.9 GB) se quedan sin memoria con grabaciones de media hora | Un proceso por transcripción, 1.0 GB cada uno; 6.7 GB con cinco |
| Tiempos de palabra | Sí, del modelo | Sí, los mismos que PyTorch | No: la conversión deja fuera esa parte del modelo. La distancia que supera la peor décima parte de los inicios de subtítulo pasa de 0.18 s a 0.43 s |
| Idioma de la grabación | Lo indica el modelo | Transcribe sin que se le indique el idioma, pero no dice cuál era | Igual que Rust |
| Grabaciones largas | El audio se corta por la voz; la memoria no depende de la duración | Corta cada 35 segundos y trata toda la grabación como un solo lote: 7.6 GB para una hora enviada completa | Rechaza el audio más largo que un tramo; quien llama debe cortarlo |
| Madurez | Una versión publicada de la biblioteca `transformers` | Versión 2.0.1, de diciembre de 2026; sus autores solo habían probado estos modelos con la compilación para procesadores ARM en Linux | El soporte para este modelo se añadió en diciembre de 2026; el programa advierte de que su ruta de audio es experimental |
| Calidad | 3.38 % | El mismo texto y los mismos tiempos que PyTorch con el mismo corte | De 3.65 % a 3.78 % |
| Cambio que exigiría | Ordenar los tramos por duración | Rust y libtorch en la imagen, un proceso por transcripción y otra forma de identificar el idioma | llama.cpp en la imagen, un proceso por transcripción, otra forma de identificar el idioma y peor exactitud de los tiempos de los subtítulos |

### Por qué no se usan

- **Rust.** Con una transcripción es el más rápido, pero cada proceso tiene su propia copia del modelo, así que tres transcripciones a la vez no caben en 8 GB. En la prueba de carga llega a 25.8× donde PyTorch llega a 38.8×. No devuelve el idioma.
- **llama.cpp.** Usa menos de la mitad de la memoria, pero no da tiempos de palabra, rechaza el audio largo, no devuelve el idioma y era experimental cuando se midió. En la prueba de carga llega a 24.8×.
- Ninguno de los dos es mejor que PyTorch una vez que PyTorch ordena sus lotes por duración.

## Las grabaciones reales

Las diez grabaciones reales no tienen transcripción humana. El estudio solo comparó los modelos sobre ellas según cuánto se aparta el texto de cada uno del texto de los demás, y esa comparación no da ninguna tasa de error. Las grabaciones se usaron con su duración completa en la [prueba de carga](page:studies/batching-and-parallelism#la-prueba-de-carga).
