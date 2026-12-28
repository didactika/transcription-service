---
title: Visión general del estudio
summary: Por qué se hizo el estudio en el que se basan los valores predeterminados del servicio, el equipo y las grabaciones que usó, qué significa cada una de sus cifras, sus limitaciones y un resumen de sus resultados.
order: 10
---

El modelo predeterminado del servicio, la forma en que agrupa el audio en lotes, la forma en que identifica los idiomas y la ausencia de cualquier limpieza del audio no se eligieron por intuición. Proceden de un estudio que comparó modelos de voz en procesadores, sin tarjeta gráfica. Esta sección presenta ese estudio: qué se midió, cómo, todas las cifras que produjo y la configuración que el servicio usa por defecto a partir de ellas.

Esta página explica las condiciones y el vocabulario que usan las demás páginas de la sección.

## Por qué se hizo el estudio

El servicio tiene que funcionar en máquinas sin tarjeta gráfica y con una cantidad fija de memoria. Un modelo exacto pero lento, o rápido pero demasiado grande, no sirve. El estudio se propuso responder a cinco preguntas:

| Pregunta | Página |
|---|---|
| Qué modelo de voz escribe menos palabras erróneas en el tiempo y la memoria disponibles | [Modelos de voz](page:studies/speech-models) |
| Cómo debe entregarse el audio al modelo y cuántas transcripciones deben ejecutarse a la vez | [Lotes y paralelismo](page:studies/batching-and-parallelism) |
| Cómo identificar el idioma de una grabación que llega sin indicarlo | [Identificación del idioma](page:studies/language-identification) |
| Si limpiar el audio antes de transcribirlo reduce los errores | [Limpieza del audio](page:studies/audio-cleaning) |
| Qué configuración se deriva de todo ello y qué cuesta | [Configuración recomendada](page:studies/recommended-configuration) |

El estudio tenía un punto de partida con el que comparar, al que estas páginas llaman *configuración de referencia*: el modelo Whisper medium ejecutado con la biblioteca `faster-whisper`, pesos de 8 bits, un beam de 5 y un tramo de audio cada vez. Es la configuración que se usaba antes del estudio.

## El equipo de pruebas

| Elemento | Valor |
|---|---|
| Procesador | Intel Core i9-14900KF, 32 hilos |
| Memoria | 64 GB |
| Tarjeta gráfica | No se usó ninguna |
| Sistema | Docker sobre WSL2 |
| Contenedor de la transcripción | 20 núcleos y 8 GB, sin memoria de intercambio |
| Contenedor de otra carga de trabajo que se ejecutaba al mismo tiempo | 8 núcleos y 4 GB, sin memoria de intercambio |
| Núcleos que quedaban libres | 2 |
| Memoria reservada para el resto de un despliegue | 1.5 GB |

Los límites de los contenedores no son los del equipo de pruebas. Son los de la máquina para la que se planificó el estudio: 30 núcleos, 12 GB de memoria y ninguna tarjeta gráfica. Todos los modelos se ejecutaron dentro del contenedor de 20 núcleos y 8 GB, de modo que un modelo que necesita más de 8 GB no llegó a ejecutarse.

El segundo contenedor solo importa en una página. Durante la prueba de carga se ejecutó en él otro modelo que exige mucha CPU, para ver cómo se comporta la transcripción cuando la máquina está ocupada además con otro trabajo. Esa carga no forma parte de este servicio y sus resultados no se presentan aquí.

## Las grabaciones

El estudio usó dos tipos de grabaciones: reales, sin transcripción humana, y públicas, que vienen con una transcripción escrita por una persona.

| Conjunto | Archivos | Duración total | Idiomas | Transcripción humana | Uso |
|---|---|---|---|---|---|
| Grabaciones reales de clases, completas | 10 | 15,359.3 s (unas 4.3 horas) | Español, portugués, francés, italiano e inglés, dos de cada uno | No | La prueba de carga y una comparación entre modelos |
| Extractos de 2 y 5 minutos tomados de esas diez grabaciones | 20 | 2 y 5 minutos cada uno | Los mismos cinco | No | La prueba previa y una comparación entre modelos |
| Habla leída en varios idiomas, cinco minutos por idioma (del conjunto de datos público FLEURS) | 6 | 1,846.3 s (30.8 minutos) | Alemán, inglés, español, francés, italiano y portugués | Sí | La tasa de error de palabras, las frases omitidas, la puntuación y las mayúsculas |
| Habla leída en español, limpia y mezclada con ruido, música u otras voces (del conjunto de datos público MLS) | 6 | 1,843.4 s (30.7 minutos) | Español | Sí | La robustez frente al ruido y la limpieza del audio |
| Habla con silencios largos, música y aplausos | 1 | 604.8 s (10.1 minutos), de los que 2 minutos 55 segundos sin habla | Español | Sí, con los intervalos sin habla marcados | El texto inventado y la exactitud de los tiempos de los subtítulos |
| Una hora continua | 1 | 3,618.9 s (60.3 minutos) | Español | Sí | Las grabaciones largas |
| Una grabación que cambia de idioma | 1 | 617.5 s (10.3 minutos) | Alemán, inglés, español, francés, italiano y portugués | Sí | La identificación del idioma |

Algunas notas sobre la tabla:

- De las diez grabaciones reales, las dos en inglés duran unos 10 y 8 minutos. Las otras ocho duran entre 26 y 35 minutos.
- Las grabaciones reales son copias de baja resolución. Su audio está más comprimido que el audio que recibe el servicio en su uso normal.
- Los archivos con ruido son la grabación limpia en español con ruido, música o un murmullo de otras voces (*babble*) añadidos 10 dB por debajo del habla. También se prepararon versiones a 5 dB y a 20 dB; no figuran en las tablas del estudio.
- Todos los modelos recibieron el mismo audio: un canal a 16 kHz, extraído una sola vez con ffmpeg.

> [!IMPORTANT]
> Las tasas de error de palabras de esta sección se midieron sobre las grabaciones de cinco minutos de habla leída, que tienen transcripción humana. No se midieron sobre las diez grabaciones reales, que no la tienen. El habla leída es más limpia que una clase grabada, así que el error en clases reales puede ser mayor que las cifras que se dan aquí.

## Cómo se ejecutó cada modelo

| Condición | Valor |
|---|---|
| Procesos | Cada modelo por separado, en su propio proceso, con el modelo cargado una sola vez |
| Hilos | 8 para una transcripción, salvo que una tabla indique otra cosa |
| Pesos | Números enteros de 8 bits (*int8*) donde el entorno de ejecución lo permite |
| Whisper | Un beam de 5, salvo que una fila indique otra cosa |
| Tiempos de palabra | Se pidieron a todos los modelos que los dan |
| Idioma | A cada modelo se le indicó el idioma real de la grabación. La identificación del idioma se midió aparte |
| Tiempo de carga | Se midió aparte de la transcripción |

Dos términos de la tabla:

- El *beam* es el número de textos alternativos que un modelo mantiene abiertos mientras escribe. Un beam de 1 mantiene solo el más probable en cada paso.
- *int8* significa que los pesos del modelo se guardan como números enteros de 8 bits en lugar de números decimales de 32 bits (*fp32* o *float32*). *bf16* es un formato intermedio de 16 bits.

### La prueba previa

Antes de la medición completa, cada modelo transcribió el primer extracto de dos minutos de una grabación real. Un modelo más lento que 1.5 veces el tiempo real en esa *prueba previa* no se siguió probando. Tres modelos se detuvieron ahí; véase [Modelos de voz](page:studies/speech-models#modelos-detenidos-en-la-prueba-previa).

## Qué significa cada cifra

| Cifra | Unidad | Cómo la calculó el estudio |
|---|---|---|
| Tasa de error de palabras (WER) | % | Palabras sustituidas, omitidas e insertadas, divididas entre las palabras de la transcripción humana. Se calculó con la biblioteca `jiwer` sobre texto normalizado: minúsculas, números escritos con letras y sin puntuación. Cuanto más baja, mejor |
| WER, media | % | La media de la WER del español, el portugués, el francés, el italiano y el inglés |
| Intervalo del 95 % | % | El intervalo de confianza que se publica con cada WER media. Dos modelos cuyos intervalos se solapan no pueden distinguirse con esta medida |
| Tasa de error de caracteres (CER) | % | El mismo cálculo sobre caracteres en lugar de palabras |
| Sustituidas, omitidas, insertadas | % de las palabras de la transcripción | Los tres tipos de error que suman la WER |
| Velocidad | `×` | Segundos de audio divididos entre segundos de reloj. Se lee como horas de audio transcritas por hora: a 10×, una hora de audio lleva seis minutos |
| Minutos por hora de audio | minutos | 60 dividido entre la velocidad |
| Memoria máxima | MB o GB | La mayor memoria residente del proceso, muestreada cada 0.2 segundos. Para un entorno de ejecución que funciona como servidor, la memoria de todos sus procesos. GB es MB dividido entre 1024 |
| Núcleos usados | núcleos | Tiempo de procesador dividido entre tiempo de reloj |
| Carga del modelo | segundos | Tiempo que tarda en cargarse el modelo en memoria |
| F1 de puntuación | % | Lo bien que el modelo coloca un final de frase o una pausa tras cada palabra, contado solo sobre las palabras que reconoció correctamente. *F1* combina en una sola cifra las marcas que coloca mal y las que omite; 100 % es perfecto |
| F1 de mayúsculas | % | Lo mismo para las palabras escritas con mayúscula inicial |
| Frases omitidas | de 125 | Frases de la transcripción humana de las que falta en el texto del modelo al menos el 80 % de las palabras |
| Palabras inventadas | palabras | Palabras que el modelo escribió dentro de los intervalos en los que nadie habla |
| Bucles de repetición | número | Lugares en los que las mismas cuatro palabras seguidas se repiten tres veces |
| Exactitud de los tiempos, mediana | ms | Para cada inicio de subtítulo de la referencia, la distancia hasta el tiempo que el modelo da a la misma palabra. La mediana es la distancia típica |
| Exactitud de los tiempos, percentil 90 | ms | La distancia que no superan nueve de cada diez inicios |
| Exactitud de los tiempos, desfase constante | ms | La parte de la distancia que es igual en todas partes y puede corregirse desplazando todos los inicios |
| Exactitud de los tiempos, percentil 90 tras eliminar el desfase | ms | La dispersión que queda una vez aplicado ese desplazamiento |

Las grabaciones reales no tienen transcripción humana, así que sobre ellas no puede calcularse ninguna WER. El estudio solo comparó los modelos sobre ellas según cuánto se aparta el texto de cada uno del texto de los demás.

## Resumen de los resultados

<img src="asset:study-speech-models-es.svg" alt="Tasa de error de palabras, velocidad y memoria máxima de cada modelo de voz en su mejor ajuste medido" width="1082" height="424" />

*Cada modelo en su mejor ajuste medido, sobre cinco minutos de habla leída en cada uno de cinco idiomas. La primera fila es el modelo por defecto del servicio; la última, la configuración en uso antes del estudio.*

La primera tabla compara la configuración que recomienda el estudio con la configuración de referencia. Ambas se midieron con una transcripción en 8 hilos, en el contenedor de 20 núcleos y 8 GB; la WER es la media de los cinco idiomas sobre las grabaciones de cinco minutos de habla leída.

| | Configuración de referencia | Recomendada |
|---|---|---|
| Modelo | Whisper medium | Cohere Transcribe 2.0 nano |
| Entorno de ejecución y ajustes | `faster-whisper`, int8, beam 5, un tramo cada vez | PyTorch, pesos de 32 bits, lotes de 4 tramos ordenados por duración |
| WER, media | 8.21 % | 3.38 % |
| Intervalo del 95 % | De 5.7 % a 11.1 % | De 2.6 % a 4.4 % |
| Velocidad | 4.5× | 31.8× |
| Minutos por hora de audio | 13.3 | 1.9 |
| Memoria máxima | 3,735 MB (3.6 GB) | 4,252 MB (4.2 GB) |
| Frases omitidas | 3 de 125 | 0 de 125 |
| Palabras omitidas | 4.20 % | 0.57 % |

La segunda tabla da la respuesta a cada pregunta, con la página que contiene las cifras.

| Pregunta | Resultado | Valor predeterminado del servicio | Página |
|---|---|---|---|
| Modelo | De 39 combinaciones de modelo, entorno de ejecución y ajustes, Cohere Transcribe 2.0 nano obtuvo la WER más baja, 3.38 %, y estuvo entre los más rápidos | Cohere Transcribe 2.0 nano es el modelo predeterminado | [Modelos de voz](page:studies/speech-models) |
| Lotes | Entregar los tramos en lotes no cambia el texto. Ordenarlos antes por duración eleva la velocidad de 22.3× a 31.8× con una transcripción en 8 hilos | Los tramos llegan al modelo en lotes, ordenados por duración | [Lotes y paralelismo](page:studies/batching-and-parallelism) |
| Hilos | Una transcripción es más rápida con 8 hilos (31.8×) que con 12 (20.5×) o con 20 (17.7×) | Pocos hilos por transcripción y varias transcripciones a la vez | [Lotes y paralelismo](page:studies/batching-and-parallelism) |
| Transcripciones a la vez | Las diez grabaciones reales en una cola, tres a la vez con 6 hilos cada una: 38.8 horas de audio por hora con 5.0 GB muestreados | Tres a la vez con 6 hilos cada una en 8 GB | [Lotes y paralelismo](page:studies/batching-and-parallelism) |
| Otros entornos de ejecución para el mismo modelo | Un entorno en Rust y llama.cpp fueron más lentos en esa cola (25.8× y 24.8×) y pierden el idioma o los tiempos de palabra | No se usan | [Modelos de voz](page:studies/speech-models#otros-entornos-para-cohere-transcribe) |
| Idioma | Whisper tiny distinguió los cinco idiomas en todos los fragmentos de 10 segundos; las marcas de idioma de Cohere Transcribe coincidieron con él en los 22 fragmentos de prueba | Las marcas del propio modelo; ningún segundo modelo | [Identificación del idioma](page:studies/language-identification) |
| Limpieza del audio | Ninguna de seis estrategias reduce el error de forma constante, y una añade 12.6 minutos por hora de audio | Sin limpieza | [Limpieza del audio](page:studies/audio-cleaning) |

## Limitaciones del estudio

- **Habla leída.** La WER procede de habla leída, más limpia que una clase. Ordena los modelos; no predice el error en una grabación concreta.
- **Cinco idiomas.** Solo se midieron el español, el portugués, el francés, el italiano y el inglés. El estudio no dice nada de los demás idiomas que acepta un modelo.
- **Solo procesadores.** Ninguna cifra se aplica a una máquina con tarjeta gráfica.
- **El equipo de pruebas.** Sus núcleos son más rápidos que los de la máquina para la que se planificó el estudio, y son de dos tipos. Las velocidades absolutas serán distintas en otra máquina; el orden entre los modelos, no.
- **Memoria muestreada.** La memoria se muestreó cada 0.2 segundos, así que los picos breves se escapan. Con tres transcripciones a la vez se observaron picos reales de 6.4 GB donde las muestras indicaban 5.0 GB. El estudio no recomienda una configuración cuya memoria muestreada quede a menos de 1.5 GB del límite.
- **Ruido.** La robustez y la limpieza se midieron solo en español, con ruido 10 dB por debajo del habla. Un audio mucho más degradado podría dar otro resultado.
- **Muestras pequeñas.** Un fragmento de cinco minutos contiene unas 780 palabras, así que medio punto de WER son unas cuatro palabras.
- **Audio comprimido.** Las grabaciones reales eran copias con un audio más comprimido que el de los originales.
