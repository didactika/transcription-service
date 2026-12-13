---
title: Limpieza del audio
summary: Las seis formas de limpiar el audio antes de transcribirlo que probó el estudio, los errores que deja cada una con dos modelos, el tiempo que añade cada una y por qué el servicio no usa ninguna.
order: 50
---

Parece natural que eliminar el ruido de una grabación antes de transcribirla reduzca los errores. El estudio puso a prueba esa idea con seis formas de limpiar el audio y dos modelos de voz. Ninguna ayudó de forma constante, y el servicio no limpia el audio. Esta página recoge las cifras.

Las condiciones son las de la [Visión general del estudio](page:studies/overview): una estación de trabajo con un procesador Intel Core i9-14900KF y sin tarjeta gráfica, y cada programa en un contenedor de 20 núcleos y 8 GB.

## Qué se probó

Cada estrategia toma el audio de una grabación y devuelve otro audio, que después se transcribe como de costumbre.

| Estrategia | Herramienta | Qué hace |
|---|---|---|
| Sin limpieza | ffmpeg | Solo extrae el audio como un canal a 16 kHz. Es el punto de comparación |
| Normalizar el volumen | ffmpeg `loudnorm` | Lleva toda la grabación al mismo nivel de volumen |
| Filtro de voz y volumen | ffmpeg | Conserva las frecuencias entre 80 y 7600 Hz, donde está la voz, y sube el volumen |
| Reducción de ruido espectral | ffmpeg `afftdn` | Estima el ruido constante y lo resta |
| Reducción de ruido con red neuronal | RNNoise | Una pequeña red neuronal entrenada para eliminar el ruido del habla |
| Realce de voz con red neuronal | MetricGAN+ | Una red neuronal que reconstruye una voz más limpia |
| Separar la voz de la música | Demucs | Una red neuronal que separa la voz del resto del sonido |

Una séptima herramienta, DeepFilterNet 3, no se ejecutó: no tenía paquete para la versión de Python que usó el estudio.

## Cómo se midió

- **Grabaciones.** Una grabación de cinco minutos de habla leída en español, con transcripción humana, y tres copias de ella mezcladas con ruido, música o un murmullo de otras voces (*babble*) 10 dB por debajo del habla.
- **Modelos.** Cohere Transcribe 2.0 nano y Whisper large-v3 turbo.
- **Cifra.** La *tasa de error de palabras* (WER): la proporción de palabras mal escritas frente a la transcripción humana. Cuanto más baja, mejor. La fila *Sin limpieza* es la cifra con la que se compara cada estrategia.

Un fragmento de cinco minutos contiene unas 780 palabras. Medio punto de WER son unas cuatro palabras, así que las diferencias pequeñas de estas tablas son un puñado de palabras.

## Errores con Cohere Transcribe 2.0 nano

| Estrategia | Limpio | Ruido 10 dB | Música 10 dB | Murmullo 10 dB |
|---|---|---|---|---|
| Sin limpieza | 3.0 % | 3.0 % | 2.3 % | 4.4 % |
| Normalizar el volumen · ffmpeg `loudnorm` | 3.0 % | 2.7 % | 3.0 % | 3.5 % |
| Filtro de voz 80–7600 Hz y volumen · ffmpeg | 3.0 % | 3.0 % | 2.3 % | 3.2 % |
| Reducción de ruido espectral · ffmpeg `afftdn` | 2.6 % | 3.1 % | 2.3 % | 3.7 % |
| Reducción de ruido con red neuronal · RNNoise | 2.3 % | 3.0 % | 1.9 % | 4.1 % |
| Realce de voz con red neuronal · MetricGAN+ | 2.7 % | 3.2 % | 2.7 % | 4.9 % |
| Separar la voz de la música · Demucs | 3.1 % | 3.6 % | 2.2 % | 4.6 % |

- Sobre la grabación limpia, ninguna estrategia cambia el resultado en más de 0.7 puntos.
- Con ruido, la mejor estrategia gana 0.3 puntos y tres de ellas pierden.
- Con otras voces, el filtro de voz gana 1.2 puntos; MetricGAN+ y Demucs pierden.
- Normalizar el volumen gana con ruido y con otras voces y pierde 0.7 puntos con música.
- RNNoise y el filtro de voz nunca pierden con este modelo. Con Whisper large-v3 turbo, más abajo, RNNoise pierde en tres columnas y el filtro de voz en dos.

## Errores con Whisper large-v3 turbo

| Estrategia | Limpio | Ruido 10 dB | Música 10 dB | Murmullo 10 dB |
|---|---|---|---|---|
| Sin limpieza | 2.1 % | 1.9 % | 1.8 % | 1.8 % |
| Normalizar el volumen · ffmpeg `loudnorm` | 2.1 % | 1.9 % | 2.3 % | 2.3 % |
| Filtro de voz 80–7600 Hz y volumen · ffmpeg | 2.1 % | 2.3 % | 2.2 % | 1.8 % |
| Reducción de ruido espectral · ffmpeg `afftdn` | 2.1 % | 2.3 % | 1.8 % | 2.4 % |
| Reducción de ruido con red neuronal · RNNoise | 2.1 % | 2.6 % | 2.3 % | 3.5 % |
| Realce de voz con red neuronal · MetricGAN+ | 2.3 % | 3.3 % | 3.1 % | 4.6 % |
| Separar la voz de la música · Demucs | 2.1 % | 2.1 % | 2.2 % | 8.5 % |

- Ninguna estrategia mejora una sola columna. Lo mejor que consiguen es dejarla como estaba.
- Las estrategias neuronales la empeoran: MetricGAN+ pasa del 1.8 % al 4.6 % con otras voces.
- Demucs lleva la WER con otras voces del 1.8 % al 8.5 %.

## El tiempo que añade cada estrategia

Segundos de proceso por cada hora de audio, en los 20 núcleos.

| Estrategia | Segundos de proceso por hora de audio |
|---|---|
| Sin limpieza · solo extraer el audio | 4.8 |
| Normalizar el volumen · ffmpeg `loudnorm` | 35.8 |
| Filtro de voz 80–7600 Hz y volumen · ffmpeg | 2.1 |
| Reducción de ruido espectral · ffmpeg `afftdn` | 8.8 |
| Reducción de ruido con red neuronal · RNNoise | 33.1 |
| Realce de voz con red neuronal · MetricGAN+ | 16.5 |
| Separar la voz de la música · Demucs | 757.4 |

Extraer el audio, que el servicio tiene que hacer en cualquier caso, cuesta 4.8 segundos por hora. Demucs añade 757.4 segundos, 12.6 minutos, a cada hora de audio: varias veces lo que tarda la propia transcripción con el modelo predeterminado, 1.9 minutos.

## Qué hace el servicio

El servicio no limpia el audio. Solo lo extrae como un canal a 16 kHz.

- Ninguna estrategia reduce los errores de forma constante, con ninguno de los dos modelos.
- Con Whisper large-v3 turbo, las estrategias neuronales son las que más perjudican.
- Ambos modelos ya resisten el ruido a este nivel: sin limpieza, Cohere Transcribe se mantiene en el 3.0 % con ruido y Whisper large-v3 turbo en el 1.9 %.
- Todas las estrategias añaden tiempo, de 2.1 segundos por hora de audio a 757.4, y la más lenta tarda más que la transcripción.

## Limitaciones

- La limpieza se probó solo en español, con ruido 10 dB por debajo del habla. Un audio mucho más degradado podría dar otro resultado.
- Una grabación de cinco minutos por condición es una muestra pequeña: las diferencias de unas pocas décimas están dentro de lo que cambia un puñado de palabras.
