---
title: Lotes y paralelismo
summary: Lo que midió el estudio sobre entregar el audio al modelo en lotes, ordenar los tramos por duración, los hilos de una transcripción, varias transcripciones a la vez, una grabación de una hora y una cola de diez grabaciones.
order: 30
---

El mismo modelo puede ser varias veces más rápido o más lento según cómo se le entregue el audio y cómo se repartan los núcleos. Esta página recoge lo que midió el estudio sobre ello y termina con la prueba de carga de la configuración predeterminada.

Las condiciones son las de la [Visión general del estudio](page:studies/overview): una estación de trabajo con un procesador Intel Core i9-14900KF y sin tarjeta gráfica, y el modelo en un contenedor de 20 núcleos y 8 GB sin memoria de intercambio. La velocidad se escribe `×` y se lee como horas de audio transcritas por hora de reloj. La memoria es la memoria residente del proceso, muestreada cada 0.2 segundos.

## Los términos

| Término | Significado |
|---|---|
| Tramo | Un intervalo de habla de como máximo 28 segundos, cortado por un detector de voz. El servicio lo llama región |
| Lote | Varios tramos que se entregan juntos al modelo, para que trabaje con ellos en una sola pasada |
| Relleno | Silencio que se añade a los tramos cortos de un lote para que todos tengan la duración del más largo |
| Hilo | Una línea de trabajo en un núcleo del procesador |
| Transcripción simultánea | Una grabación que se transcribe mientras se transcriben otras. El motor del servicio llama ranura al lugar que ocupa cada una |
| N × M | N transcripciones a la vez con M hilos cada una |

## Los lotes no cambian el texto

Cohere Transcribe 2.0 nano se ejecutó con un tramo cada vez, con lotes de 4 y con lotes de 8. La *tasa de error de palabras* (WER), la proporción de palabras mal escritas frente a una transcripción humana, es la media de cinco idiomas sobre grabaciones de cinco minutos de habla leída. La velocidad y la memoria son las de una transcripción en 8 hilos.

| Tramos por lote | WER | Velocidad | Memoria máxima |
|---|---|---|---|
| 1 | 3.38 % | 15.5× | 3.6 GB |
| 4 | 3.38 % | 22.3× | 3.9 GB |
| 8 | 3.38 % | 23.7× | 4.8 GB |

El texto es el mismo en los tres casos. Los lotes de 4 son un 44 % más rápidos que un tramo cada vez. Los lotes de 8 añaden poca velocidad y casi 1 GB de memoria.

## Lotes con los tramos ordenados

En un lote, PyTorch lleva cada tramo a la duración del más largo añadiéndole relleno, y el modelo dedica tiempo a ese relleno. Cuando los tramos se ordenan por duración antes de agruparlos en lotes, cada lote contiene tramos de duración parecida y la mayor parte del relleno desaparece. El texto no cambia: cada tramo se sigue transcribiendo por separado.

| Medición | Lotes de 4 | Lotes de 4, ordenados | Lotes de 8 | Lotes de 8, ordenados |
|---|---|---|---|---|
| Una transcripción, 8 hilos, grabaciones de cinco minutos | 22.3× | 31.8× | 23.7× | 33.3× |
| Memoria máxima en esa ejecución | 3.9 GB | 4.2 GB | 4.8 GB | 4.6 GB |
| Una grabación de una hora | 13.8× | 30.9× | Sin medir | 36.6× |
| La cola de diez grabaciones reales, 3 × 6 | 30.9× | 38.8× | Sin medir | 46.1× |
| Memoria muestreada en esa cola | 5.1 GB | 5.0 GB | Sin medir | 6.5 GB |

La ordenación da entre un 26 % y un 124 % más de velocidad, con el mismo texto y aproximadamente la misma memoria. La ganancia es mayor en la grabación de una hora.

El motor del servicio ordena por duración las regiones de cada ventana antes de agruparlas en lotes.

## Hilos para una transcripción

Una transcripción se ejecutó con 4, 8, 12 y 20 hilos. Cada ejecución transcribió unos cinco minutos de audio.

| Modelo y ajustes | 4 hilos | 8 hilos | 12 hilos | 20 hilos |
|---|---|---|---|---|
| Cohere Transcribe 2.0 nano, lotes de 4 ordenados | 22.0× | 31.8× | 20.5× | 17.7× |
| Cohere Transcribe 2.0 nano, lotes de 8 ordenados | 23.4× | 31.8× | 25.3× | 24.7× |
| Cohere Transcribe 2.0 nano, lotes de 4 | 11.3× | 15.7× | 11.0× | 10.5× |
| Whisper large-v3 turbo, lotes de 8, beam 1 | 5.3× | 6.9× | 6.2× | 5.8× |
| Parakeet-TDT 0.6B v3, pesos de 32 bits | 11.3× | 13.5× | 13.7× | 11.4× |

Cohere Transcribe y Whisper large-v3 turbo son más rápidos con 8 hilos, y más lentos con 12 o 20. Parakeet no gana nada por encima de 8 hilos: 13.5× con 8 y 13.7× con 12. Con PyTorch, los hilos adicionales ni siquiera se usan: los lotes ordenados de 4 mantienen ocupados 4.5 núcleos con 12 hilos y 5.3 con 20.

La conclusión del estudio es que los núcleos rinden más dedicados a más transcripciones a la vez que a más hilos para cada una.

## Varias transcripciones a la vez

Después, los 20 núcleos se repartieron entre varias transcripciones: 2 × 10, 3 × 6, 4 × 5 y 5 × 4. La tabla recoge todas las ejecuciones, junto con las ejecuciones de una sola transcripción de la sección anterior.

Cómo leerla:

- Cada transcripción recibió unos cinco minutos de audio. Los segundos de reloj multiplicados por la velocidad dan unos 300 segundos de audio por transcripción.
- *Una copia compartida del modelo* indica si todas las transcripciones trabajan en un solo proceso con el modelo cargado una sola vez. Donde dice que no, cada transcripción tiene su propio proceso y su propia copia.
- *Horas de audio por hora* suma todas las transcripciones de la ejecución.
- Una ejecución que no cupo en los 8 GB del contenedor no tiene cifras. Para algunas se indica la memoria alcanzada antes de que se detuviera el proceso.

| Modelo y ajustes | Transcripciones × hilos | Una copia compartida del modelo | Horas de audio por hora | Núcleos usados | Memoria máxima (MB) | Memoria máxima | Segundos de reloj | Ejecución |
|---|---|---|---|---|---|---|---|---|
| Cohere Transcribe 2.0 nano · PyTorch fp32, lotes de 4 | 1 × 4 | sí | 11.3× | 3.9 | 4014 | 3.9 GB | 26.4 | ejecutada |
| Cohere Transcribe 2.0 nano · PyTorch fp32, lotes de 4 | 1 × 8 | sí | 15.7× | 7.7 | 3875 | 3.8 GB | 19.1 | ejecutada |
| Cohere Transcribe 2.0 nano · PyTorch fp32, lotes de 4 | 1 × 12 | sí | 11.0× | 4.8 | 4081 | 4.0 GB | 27.2 | ejecutada |
| Cohere Transcribe 2.0 nano · PyTorch fp32, lotes de 4 | 1 × 20 | sí | 10.5× | 5.6 | 4034 | 3.9 GB | 28.5 | ejecutada |
| Cohere Transcribe 2.0 nano · PyTorch fp32, lotes de 4 | 2 × 10 | sí | 20.5× | 8.4 | 4567 | 4.5 GB | 29.2 | ejecutada |
| Cohere Transcribe 2.0 nano · PyTorch fp32, lotes de 4 | 3 × 6 | sí | 23.0× | 8.8 | 5057 | 4.9 GB | 39.1 | ejecutada |
| Cohere Transcribe 2.0 nano · PyTorch fp32, lotes de 4 | 4 × 5 | sí | 23.6× | 9.7 | 5857 | 5.7 GB | 50.8 | ejecutada |
| Cohere Transcribe 2.0 nano · PyTorch fp32, lotes de 4 | 5 × 4 | sí | 22.7× | 17.2 | 6370 | 6.2 GB | 66.0 | ejecutada |
| Cohere Transcribe 2.0 nano · PyTorch fp32, lotes de 8 ordenados por duración | 1 × 4 | sí | 23.4× | 3.9 | 4459 | 4.4 GB | 12.8 | ejecutada |
| Cohere Transcribe 2.0 nano · PyTorch fp32, lotes de 8 ordenados por duración | 1 × 8 | sí | 31.8× | 7.5 | 4245 | 4.1 GB | 9.4 | ejecutada |
| Cohere Transcribe 2.0 nano · PyTorch fp32, lotes de 8 ordenados por duración | 1 × 12 | sí | 25.3× | 5.2 | 4021 | 3.9 GB | 11.8 | ejecutada |
| Cohere Transcribe 2.0 nano · PyTorch fp32, lotes de 8 ordenados por duración | 1 × 20 | sí | 24.7× | 6.7 | 4656 | 4.5 GB | 12.1 | ejecutada |
| Cohere Transcribe 2.0 nano · PyTorch fp32, lotes de 8 ordenados por duración | 2 × 10 | sí | 37.2× | 9.3 | 5496 | 5.4 GB | 16.1 | ejecutada |
| Cohere Transcribe 2.0 nano · PyTorch fp32, lotes de 8 ordenados por duración | 3 × 6 | sí | 43.3× | 10.5 | 6498 | 6.3 GB | 20.8 | ejecutada |
| Cohere Transcribe 2.0 nano · PyTorch fp32, lotes de 8 ordenados por duración | 4 × 5 | — | — | — | — | — | — | no ejecutada: sin memoria |
| Cohere Transcribe 2.0 nano · PyTorch fp32, lotes de 8 ordenados por duración | 5 × 4 | — | — | — | — | — | — | no ejecutada: sin memoria |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF bf16 | 1 × 4 | no | 10.5× | 3.9 | 1429 | 1.4 GB | 28.7 | ejecutada |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF bf16 | 1 × 8 | no | 16.0× | 7.7 | 1430 | 1.4 GB | 18.8 | ejecutada |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF bf16 | 1 × 12 | no | 17.8× | 11.5 | 1427 | 1.4 GB | 16.9 | ejecutada |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF bf16 | 1 × 20 | no | 20.0× | 19.1 | 1429 | 1.4 GB | 15.0 | ejecutada |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF bf16 | 2 × 10 | no | 24.9× | 18.7 | 2770 | 2.7 GB | 24.1 | ejecutada |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF bf16 | 3 × 6 | no | 24.3× | 16.7 | 4094 | 4.0 GB | 37.0 | ejecutada |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF bf16 | 4 × 5 | no | 27.0× | 18.3 | 5421 | 5.3 GB | 44.4 | ejecutada |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF bf16 | 5 × 4 | no | 27.6× | 18.3 | 6734 | 6.6 GB | 54.4 | ejecutada |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF q8 | 1 × 4 | no | 12.8× | 3.9 | 1033 | 1.0 GB | 23.5 | ejecutada |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF q8 | 1 × 8 | no | 17.9× | 7.8 | 1033 | 1.0 GB | 16.8 | ejecutada |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF q8 | 1 × 12 | no | 13.3× | 11.6 | 1033 | 1.0 GB | 22.5 | ejecutada |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF q8 | 1 × 20 | no | 19.0× | 19.2 | 1034 | 1.0 GB | 15.8 | ejecutada |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF q8 | 2 × 10 | no | 21.9× | 19.1 | 1976 | 1.9 GB | 27.4 | ejecutada |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF q8 | 3 × 6 | no | 21.9× | 16.9 | 2905 | 2.8 GB | 41.2 | ejecutada |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF q8 | 4 × 5 | no | 24.9× | 18.5 | 3842 | 3.8 GB | 48.2 | ejecutada |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF q8 | 5 × 4 | no | 26.7× | 18.6 | 4751 | 4.6 GB | 56.2 | ejecutada |
| Cohere Transcribe 2.0 nano · PyTorch fp32, tramos fijos de 30 s sin detector de voz | 1 × 4 | sí | 24.1× | 4.0 | 4657 | 4.5 GB | 12.5 | ejecutada |
| Cohere Transcribe 2.0 nano · PyTorch fp32, tramos fijos de 30 s sin detector de voz | 1 × 8 | sí | 28.4× | 7.9 | 4190 | 4.1 GB | 10.6 | ejecutada |
| Cohere Transcribe 2.0 nano · PyTorch fp32, tramos fijos de 30 s sin detector de voz | 1 × 12 | sí | 24.8× | 5.4 | 3996 | 3.9 GB | 12.1 | ejecutada |
| Cohere Transcribe 2.0 nano · PyTorch fp32, tramos fijos de 30 s sin detector de voz | 1 × 20 | sí | 23.3× | 6.7 | 4276 | 4.2 GB | 12.9 | ejecutada |
| Cohere Transcribe 2.0 nano · PyTorch fp32, tramos fijos de 30 s sin detector de voz | 2 × 10 | sí | 37.2× | 9.6 | 5943 | 5.8 GB | 16.1 | ejecutada |
| Cohere Transcribe 2.0 nano · PyTorch fp32, tramos fijos de 30 s sin detector de voz | 3 × 6 | sí | 41.5× | 10.4 | 6749 | 6.6 GB | 21.7 | ejecutada |
| Cohere Transcribe 2.0 nano · PyTorch fp32, tramos fijos de 30 s sin detector de voz | 4 × 5 | — | — | — | — | — | — | no ejecutada: sin memoria |
| Cohere Transcribe 2.0 nano · PyTorch fp32, tramos fijos de 30 s sin detector de voz | 5 × 4 | — | — | — | — | — | — | no ejecutada: sin memoria |
| Cohere Transcribe 2.0 nano · Rust + libtorch, tramos de voz | 1 × 4 | no | 18.4× | 3.9 | 3413 | 3.3 GB | 16.3 | ejecutada |
| Cohere Transcribe 2.0 nano · Rust + libtorch, tramos de voz | 1 × 8 | no | 21.4× | 7.7 | 3291 | 3.2 GB | 14.0 | ejecutada |
| Cohere Transcribe 2.0 nano · Rust + libtorch, tramos de voz | 1 × 12 | no | 8.8× | 3.5 | 3385 | 3.3 GB | 34.0 | ejecutada |
| Cohere Transcribe 2.0 nano · Rust + libtorch, tramos de voz | 1 × 20 | no | 7.7× | 3.6 | 3391 | 3.3 GB | 39.0 | ejecutada |
| Cohere Transcribe 2.0 nano · Rust + libtorch, tramos de voz | 2 × 10 | no | 27.8× | 18.9 | 6577 | 6.4 GB | 21.6 | ejecutada |
| Cohere Transcribe 2.0 nano · Rust + libtorch, tramos de voz | 3 × 6 | — | — | — | 8023 | 7.8 GB | — | no ejecutada: el proceso servidor fue eliminado (salida -9) |
| Cohere Transcribe 2.0 nano · Rust + libtorch, tramos de voz | 4 × 5 | no | — | — | 7777 | 7.6 GB | — | no ejecutada: sin memoria, el proceso servidor fue eliminado |
| Cohere Transcribe 2.0 nano · Rust + libtorch, tramos de voz | 5 × 4 | no | — | — | 6881 | 6.7 GB | — | no ejecutada: sin memoria, el proceso servidor fue eliminado |
| Cohere Transcribe 2.0 nano · Rust + libtorch, troceado propio | 1 × 4 | no | 28.4× | 3.9 | 3573 | 3.5 GB | 10.6 | ejecutada |
| Cohere Transcribe 2.0 nano · Rust + libtorch, troceado propio | 1 × 8 | no | 38.9× | 7.9 | 3553 | 3.5 GB | 7.7 | ejecutada |
| Cohere Transcribe 2.0 nano · Rust + libtorch, troceado propio | 1 × 12 | no | 34.9× | 11.8 | 3557 | 3.5 GB | 8.6 | ejecutada |
| Cohere Transcribe 2.0 nano · Rust + libtorch, troceado propio | 1 × 20 | no | 39.4× | 15.7 | 3562 | 3.5 GB | 7.6 | ejecutada |
| Cohere Transcribe 2.0 nano · Rust + libtorch, troceado propio | 2 × 10 | no | 47.9× | 19.5 | 7038 | 6.9 GB | 12.5 | ejecutada |
| Cohere Transcribe 2.0 nano · Rust + libtorch, troceado propio | 3 × 6 | no | — | — | 8171 | 8.0 GB | — | no ejecutada: sin memoria, el proceso servidor fue eliminado |
| Cohere Transcribe 2.0 nano · Rust + libtorch, troceado propio | 4 × 5 | — | — | — | 7381 | 7.2 GB | — | no ejecutada: el proceso servidor fue eliminado (salida -9) |
| Cohere Transcribe 2.0 nano · Rust + libtorch, troceado propio | 5 × 4 | no | — | — | 8576 | 8.4 GB | — | no ejecutada: sin memoria, el proceso servidor fue eliminado |
| Cohere Transcribe 2.0 nano · Rust + libtorch, ventanas de 5 min | 1 × 4 | no | 30.3× | 4.0 | 3559 | 3.5 GB | 9.9 | ejecutada |
| Cohere Transcribe 2.0 nano · Rust + libtorch, ventanas de 5 min | 1 × 8 | no | 39.7× | 7.9 | 3566 | 3.5 GB | 7.5 | ejecutada |
| Cohere Transcribe 2.0 nano · Rust + libtorch, ventanas de 5 min | 1 × 12 | no | 34.4× | 11.8 | 3497 | 3.4 GB | 8.7 | ejecutada |
| Cohere Transcribe 2.0 nano · Rust + libtorch, ventanas de 5 min | 1 × 20 | no | 38.5× | 15.7 | 3538 | 3.5 GB | 7.8 | ejecutada |
| Cohere Transcribe 2.0 nano · Rust + libtorch, ventanas de 5 min | 2 × 10 | no | 47.0× | 19.2 | 7064 | 6.9 GB | 12.8 | ejecutada |
| Cohere Transcribe 2.0 nano · Rust + libtorch, ventanas de 5 min | 3 × 6 | no | — | — | 8418 | 8.2 GB | — | no ejecutada: sin memoria, el proceso servidor fue eliminado |
| Cohere Transcribe 2.0 nano · Rust + libtorch, ventanas de 5 min | 4 × 5 | no | — | — | 7512 | 7.3 GB | — | no ejecutada: sin memoria, el proceso servidor fue eliminado |
| Cohere Transcribe 2.0 nano · Rust + libtorch, ventanas de 5 min | 5 × 4 | no | — | — | 7720 | 7.5 GB | — | no ejecutada: sin memoria, el proceso servidor fue eliminado |
| Cohere Transcribe 2.0 nano · PyTorch fp32, lotes de 4 ordenados por duración | 1 × 4 | sí | 22.0× | 3.8 | 3879 | 3.8 GB | 13.6 | ejecutada |
| Cohere Transcribe 2.0 nano · PyTorch fp32, lotes de 4 ordenados por duración | 1 × 8 | sí | 31.8× | 7.6 | 3440 | 3.4 GB | 9.4 | ejecutada |
| Cohere Transcribe 2.0 nano · PyTorch fp32, lotes de 4 ordenados por duración | 1 × 12 | sí | 20.5× | 4.5 | 3427 | 3.3 GB | 14.6 | ejecutada |
| Cohere Transcribe 2.0 nano · PyTorch fp32, lotes de 4 ordenados por duración | 1 × 20 | sí | 17.7× | 5.3 | 3791 | 3.7 GB | 16.9 | ejecutada |
| Cohere Transcribe 2.0 nano · PyTorch fp32, lotes de 4 ordenados por duración | 2 × 10 | sí | 32.6× | 8.1 | 4198 | 4.1 GB | 18.4 | ejecutada |
| Cohere Transcribe 2.0 nano · PyTorch fp32, lotes de 4 ordenados por duración | 3 × 6 | sí | 38.6× | 9.1 | 4576 | 4.5 GB | 23.3 | ejecutada |
| Cohere Transcribe 2.0 nano · PyTorch fp32, lotes de 4 ordenados por duración | 4 × 5 | sí | 38.9× | 9.4 | 6045 | 5.9 GB | 30.8 | ejecutada |
| Cohere Transcribe 2.0 nano · PyTorch fp32, lotes de 4 ordenados por duración | 5 × 4 | sí | 26.1× | 17.2 | 6635 | 6.5 GB | 57.4 | ejecutada |
| Whisper large-v3-turbo · faster-whisper int8, lotes de 8, beam 1 | 1 × 4 | sí | 5.3× | 3.8 | 3666 | 3.6 GB | 56.2 | ejecutada |
| Whisper large-v3-turbo · faster-whisper int8, lotes de 8, beam 1 | 1 × 8 | sí | 6.9× | 7.0 | 3670 | 3.6 GB | 43.6 | ejecutada |
| Whisper large-v3-turbo · faster-whisper int8, lotes de 8, beam 1 | 1 × 12 | sí | 6.2× | 5.9 | 3670 | 3.6 GB | 48.6 | ejecutada |
| Whisper large-v3-turbo · faster-whisper int8, lotes de 8, beam 1 | 1 × 20 | sí | 5.8× | 6.7 | 3657 | 3.6 GB | 52.2 | ejecutada |
| Whisper large-v3-turbo · faster-whisper int8, lotes de 8, beam 1 | 2 × 10 | sí | 9.3× | 10.8 | 5504 | 5.4 GB | 64.2 | ejecutada |
| Whisper large-v3-turbo · faster-whisper int8, lotes de 8, beam 1 | 3 × 6 | sí | 10.3× | 10.9 | 7350 | 7.2 GB | 87.8 | ejecutada |
| Whisper large-v3-turbo · faster-whisper int8, lotes de 8, beam 1 | 4 × 5 | — | — | — | — | — | — | no ejecutada: sin memoria |
| Whisper large-v3-turbo · faster-whisper int8, lotes de 8, beam 1 | 5 × 4 | — | — | — | — | — | — | no ejecutada: sin memoria |
| Parakeet-TDT 0.6B v3 · ONNX fp32 | 1 × 4 | no | 11.3× | 5.0 | 3201 | 3.1 GB | 26.7 | ejecutada |
| Parakeet-TDT 0.6B v3 · ONNX fp32 | 1 × 8 | no | 13.5× | 10.0 | 3202 | 3.1 GB | 22.2 | ejecutada |
| Parakeet-TDT 0.6B v3 · ONNX fp32 | 1 × 12 | no | 13.7× | 14.5 | 3202 | 3.1 GB | 22.0 | ejecutada |
| Parakeet-TDT 0.6B v3 · ONNX fp32 | 1 × 20 | no | 11.4× | 19.9 | 3211 | 3.1 GB | 26.3 | ejecutada |
| Parakeet-TDT 0.6B v3 · ONNX fp32 | 2 × 10 | no | 16.9× | 19.2 | 6244 | 6.1 GB | 35.5 | ejecutada |
| Parakeet-TDT 0.6B v3 · ONNX fp32 | 3 × 6 | — | — | — | — | — | — | no ejecutada: sin memoria |
| Parakeet-TDT 0.6B v3 · ONNX fp32 | 4 × 5 | — | — | — | — | — | — | no ejecutada: sin memoria |
| Parakeet-TDT 0.6B v3 · ONNX fp32 | 5 × 4 | — | — | — | — | — | — | no ejecutada: sin memoria |

> [!NOTE]
> Las velocidades de esta tabla se midieron con un audio distinto del de la tabla de velocidad de [Modelos de voz](page:studies/speech-models#velocidad-y-memoria), y las dos no siempre coinciden. Los lotes de 4 sin ordenar con una transcripción en 8 hilos dan 15.7× aquí y 22.3× allí.

Lo que muestra la tabla para Cohere Transcribe en lotes ordenados de 4:

| Reparto | Horas de audio por hora | Memoria máxima | Núcleos usados |
|---|---|---|---|
| 1 × 8 | 31.8× | 3.4 GB | 7.6 |
| 2 × 10 | 32.6× | 4.1 GB | 8.1 |
| 3 × 6 | 38.6× | 4.5 GB | 9.1 |
| 4 × 5 | 38.9× | 5.9 GB | 9.4 |
| 5 × 4 | 26.1× | 6.5 GB | 17.2 |

- Tres a la vez con 6 hilos es el punto en el que la velocidad deja de crecer. Cuatro a la vez dan la misma velocidad con 1.4 GB más.
- Cinco a la vez son más lentas que tres y usan casi el doble de núcleos.
- Los lotes ordenados de 8 llegan a 43.3× con tres a la vez, con 6.3 GB. Cuatro a la vez ya no caben en 8 GB.

Y para los demás modelos y entornos de ejecución:

- **Whisper large-v3 turbo** llega a 10.3× con tres a la vez, con 7.2 GB. Cuatro no caben.
- **Parakeet** carga una copia del modelo por transcripción: dos a la vez ocupan 6.1 GB y dan 16.9×; tres no caben.
- **El entorno de Rust** también carga una copia por transcripción. Dos a la vez dan de 47.0× a 47.9× con las formas rápidas de cortar, con unos 6.9 GB; tres no caben.
- **llama.cpp** ocupa alrededor de 1.0 GB por transcripción a 8 bits. Cinco a la vez dan 26.7× con 4.6 GB y mantienen ocupados más de 18 núcleos.

## Una grabación de una hora

Una grabación de una hora, en español y con transcripción humana, se transcribió completa para ver si los errores, la velocidad o la memoria cambian con la duración.

| Modelo y ajustes | WER de la hora completa | Velocidad | Memoria máxima (MB) | Memoria máxima |
|---|---|---|---|---|
| Cohere Transcribe 2.0 nano · PyTorch fp32, lotes de 4 | 3.3 % | 13.8× | 4504 | 4.4 GB |
| Cohere Transcribe 2.0 nano · PyTorch fp32, lotes de 8 ordenados por duración | 3.3 % | 36.6× | 5145 | 5.0 GB |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF bf16 | 3.3 % | 16.4× | 2347 | 2.3 GB |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF q4 + codificador q8 | 3.4 % | 21.2× | 1948 | 1.9 GB |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF q8 | 3.4 % | 16.4× | 1946 | 1.9 GB |
| Cohere Transcribe 2.0 nano · PyTorch fp32, tramos fijos de 30 s sin detector de voz | 3.4 % | 33.8× | 5413 | 5.3 GB |
| Cohere Transcribe 2.0 nano · Rust + libtorch, tramos de voz | 3.3 % | 8.5× | 4199 | 4.1 GB |
| Cohere Transcribe 2.0 nano · Rust + libtorch, troceado propio | 3.5 % | 37.5× | 7743 | 7.6 GB |
| Cohere Transcribe 2.0 nano · Rust + libtorch, ventanas de 5 min | 3.3 % | 37.5× | 5154 | 5.0 GB |
| Cohere Transcribe 2.0 nano · PyTorch fp32, lotes de 4 ordenados por duración | 3.3 % | 30.9× | 4163 | 4.1 GB |
| Whisper large-v3-turbo · faster-whisper int8, lotes de 8, beam 1 | 4.3 % | 8.0× | 4410 | 4.3 GB |
| Parakeet-TDT 0.6B v3 · ONNX fp32 | 6.5 % | 17.4× | 4292 | 4.2 GB |

La WER de la hora completa es del 3.3 % para Cohere Transcribe con PyTorch, sea cual sea la forma de agrupar en lotes. La velocidad y la memoria sí cambian:

- Los lotes de 4 sin ordenar bajan a 13.8×. Ordenados, se mantienen en 30.9× con 4.1 GB.
- El entorno de Rust con su troceado propio trata toda la grabación como un solo lote y llega a 7.6 GB, al borde del límite.
- Whisper large-v3 turbo se mantiene en el 4.3 % y 8.0×; Parakeet sube al 6.5 %.

La tabla siguiente da la WER de cada tramo de cinco minutos de la hora, para ver si un modelo empeora a medida que avanza la grabación.

| Modelo y ajustes | 0–5 min | 5–10 min | 10–15 min | 15–20 min | 20–25 min | 25–30 min | 30–35 min | 35–40 min | 40–45 min | 45–50 min | 50–55 min | 55–60 min |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Cohere Transcribe 2.0 nano · PyTorch fp32, lotes de 4 | 4.6 % | 3.9 % | 3.6 % | 4.1 % | 3.0 % | 3.8 % | 1.8 % | 1.2 % | 4.5 % | 3.6 % | 3.2 % | 2.6 % |
| Cohere Transcribe 2.0 nano · PyTorch fp32, lotes de 8 ordenados por duración | 4.6 % | 3.9 % | 3.6 % | 4.1 % | 3.0 % | 3.8 % | 1.8 % | 1.2 % | 4.5 % | 3.6 % | 3.2 % | 2.6 % |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF bf16 | 4.7 % | 3.9 % | 3.2 % | 4.0 % | 3.1 % | 4.1 % | 2.1 % | 0.9 % | 4.5 % | 3.6 % | 3.2 % | 3.0 % |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF q4 + codificador q8 | 4.1 % | 4.3 % | 3.5 % | 4.4 % | 2.7 % | 4.0 % | 2.7 % | 1.0 % | 4.5 % | 3.7 % | 3.3 % | 2.7 % |
| Cohere Transcribe 2.0 nano · llama.cpp GGUF q8 | 4.7 % | 3.9 % | 2.9 % | 4.3 % | 3.3 % | 4.0 % | 2.2 % | 1.2 % | 4.4 % | 3.9 % | 3.8 % | 2.6 % |
| Cohere Transcribe 2.0 nano · PyTorch fp32, tramos fijos de 30 s sin detector de voz | 4.9 % | 3.7 % | 3.2 % | 4.3 % | 3.0 % | 3.7 % | 1.6 % | 1.7 % | 4.3 % | 4.0 % | 3.7 % | 2.7 % |
| Cohere Transcribe 2.0 nano · Rust + libtorch, tramos de voz | 4.6 % | 3.9 % | 3.6 % | 4.1 % | 3.0 % | 3.8 % | 1.8 % | 1.2 % | 4.5 % | 3.6 % | 3.2 % | 2.6 % |
| Cohere Transcribe 2.0 nano · Rust + libtorch, troceado propio | 4.6 % | 4.0 % | 3.3 % | 4.1 % | 3.0 % | 3.8 % | 2.1 % | 1.9 % | 4.9 % | 3.8 % | 3.3 % | 3.8 % |
| Cohere Transcribe 2.0 nano · Rust + libtorch, ventanas de 5 min | 4.6 % | 3.3 % | 3.2 % | 4.4 % | 2.8 % | 4.0 % | 2.0 % | 1.7 % | 3.9 % | 3.8 % | 3.3 % | 3.1 % |
| Cohere Transcribe 2.0 nano · PyTorch fp32, lotes de 4 ordenados por duración | 4.6 % | 3.9 % | 3.6 % | 4.1 % | 3.0 % | 3.8 % | 1.8 % | 1.2 % | 4.5 % | 3.6 % | 3.2 % | 2.6 % |
| Whisper large-v3-turbo · faster-whisper int8, lotes de 8, beam 1 | 4.1 % | 5.7 % | 3.2 % | 4.1 % | 3.4 % | 4.6 % | 2.8 % | 1.6 % | 6.2 % | 4.7 % | 5.0 % | 5.3 % |
| Parakeet-TDT 0.6B v3 · ONNX fp32 | 6.2 % | 5.7 % | 4.6 % | 7.0 % | 4.5 % | 5.0 % | 2.6 % | 2.3 % | 4.4 % | 16.3 % | 4.8 % | 12.3 % |

Cohere Transcribe no se degrada a lo largo de la hora: sus ventanas van del 1.2 % al 4.6 % sin ninguna tendencia. Parakeet tiene dos ventanas por encima del 12 %.

## La prueba de carga

La última prueba es la más próxima al trabajo real. Las diez grabaciones reales de clases, unas 4.3 horas de audio en cinco idiomas, se pusieron en una sola cola sobre los 20 núcleos de la transcripción. Al mismo tiempo, una traducción se ejecutaba en su propio contenedor de 8 núcleos y traducía subtítulos sin parar, para que la máquina estuviera tan ocupada como lo estaría en uso.

Estas grabaciones no tienen transcripción humana, así que esta prueba mide la velocidad y la memoria, no los errores.

| Configuración | Transcripciones × hilos | Horas de audio por hora | Tiempo para la cola | Memoria de la transcripción | Núcleos ocupados | Velocidad de la traducción simultánea | Memoria de la traducción | Total con una reserva de 1.5 GB |
|---|---|---|---|---|---|---|---|---|
| Cohere Transcribe 2.0 nano, PyTorch, lotes de 4 ordenados | 3 × 6 | 38.8× | 6.6 minutos | 5.0 GB | 9.0 | 200 palabras por segundo | 2.0 GB | 8.5 GB |
| Cohere Transcribe 2.0 nano, PyTorch, lotes de 8 ordenados | 3 × 6 | 46.1× | 5.5 minutos | 6.5 GB | 10.5 | 186 palabras por segundo | 2.1 GB | 10.1 GB |
| Cohere Transcribe 2.0 nano, PyTorch, lotes de 4 | 3 × 6 | 30.9× | 8.3 minutos | 5.1 GB | 9.2 | 228 palabras por segundo | 2.2 GB | 8.8 GB |
| Cohere Transcribe 2.0 nano, Rust, ventanas de 5 minutos | 1 × 8 | 25.8× | 9.9 minutos | 4.9 GB | 4.9 | 230 palabras por segundo | 2.1 GB | 8.5 GB |
| Cohere Transcribe 2.0 nano, llama.cpp, 8 bits | 5 × 4 | 24.8× | 10.3 minutos | 6.7 GB | 17.7 | 124 palabras por segundo | 2.1 GB | 10.3 GB |
| Cohere Transcribe 2.0 nano, Rust, ventanas de 5 minutos | 1 × 20 | 20.4× | 12.5 minutos | 4.9 GB | 5.3 | 253 palabras por segundo | 2.0 GB | 8.4 GB |

Las cifras de memoria son muestreadas. La última columna suma la memoria de la transcripción, la memoria de la traducción y 1.5 GB reservados para el resto de un despliegue; la máquina para la que se planificó el estudio tiene 12 GB.

Lo que muestra la prueba:

- **Los lotes ordenados de 4, tres a la vez con 6 hilos**, transcriben 38.8 horas de audio por hora: la cola de 4.3 horas tarda 6.6 minutos. Una hora de audio cuesta 60 / 38.8 = 1.55 minutos de máquina.
- **Los lotes ordenados de 8** son un 19 % más rápidos, con 6.5 GB muestreados. El estudio observó picos reales de 6.4 GB donde las muestras indicaban 5.0 GB, así que esta configuración queda demasiado cerca del límite de 8 GB.
- **Sin ordenación**, la misma configuración da 30.9×.
- **El entorno de Rust** da 25.8× con su único proceso de 8 hilos, y menos con 20 hilos.
- **llama.cpp** necesita cinco procesos y casi todos los núcleos para llegar a 24.8×, y ralentiza la traducción simultánea hasta 124 palabras por segundo.

## Lo que el servicio toma de aquí

| Resultado | En el servicio |
|---|---|
| Tramos de como máximo 28 segundos, cortados por la voz | `REGION_MAX_SECONDS`, 28 por defecto |
| Lotes ordenados por duración | El motor ordena por duración las regiones de cada ventana antes de agruparlas en lotes |
| Pocos hilos por transcripción | Cuando planifica por sí mismo, el motor da a cada ranura como máximo 4 hilos |
| Varias a la vez en un solo proceso, con una sola copia del modelo | Las ranuras del motor comparten los modelos cargados |
| 3 × 6 con lotes de 4 en 20 núcleos y 8 GB | `ENGINE_SLOTS=3`, `ENGINE_THREADS_PER_SLOT=6`, `ENGINE_BATCH_SIZE=4` |

Por defecto, el motor calcula su propio plan a partir de los núcleos y la memoria de su contenedor, y ese plan no es el punto de trabajo del estudio. En un contenedor de 20 núcleos y 8 GiB con el modelo predeterminado, el plan es de 5 ranuras de 4 hilos con lotes de 8. En el estudio, el reparto 5 × 4 dio 26.1× con lotes ordenados de 4, menos que 3 × 6, y no cupo en 8 GB con lotes ordenados de 8. El programa de pruebas del estudio no es el motor del servicio, así que esas cifras no dicen cómo se comporta el motor con su propio plan; son un motivo para medirlo, o para fijar los tres valores a mano. Para trabajar exactamente en el punto del estudio, véase [Reproducir el punto de trabajo del estudio](page:guides/deployment-and-sizing#reproducir-el-punto-de-trabajo-del-estudio); para saber cómo planifica el motor, véase [Ventanas y capacidad](page:concepts/windows-and-capacity#el-plan-de-capacidad-del-motor).
