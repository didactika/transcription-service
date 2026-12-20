---
title: Identificación del idioma
summary: Los detectores de idioma que comparó el estudio, con qué frecuencia acierta cada uno con fragmentos de 3, 10 y 30 segundos, qué cuesta cada uno, qué idiomas se confunden y cómo identifica el servicio los idiomas como resultado.
order: 40
---

Una grabación puede llegar sin su idioma, y al modelo hay que indicarle en qué idioma escribir. El estudio comparó varias formas de identificar el idioma a partir del sonido entre ellas una que no añade un segundo modelo. Esta página recoge esos resultados.

Las condiciones son las de la [Visión general del estudio](page:studies/overview): una estación de trabajo con un procesador Intel Core i9-14900KF, sin tarjeta gráfica, y 8 hilos para cada detector.

## Qué se comparó

Un *detector de idioma* es un modelo que escucha un tramo de audio y nombra su idioma.

| Detector | Qué es |
|---|---|
| Whisper tiny, base, small y medium | La detección de idioma de los modelos de voz Whisper, ejecutada con la biblioteca `faster-whisper`. Cada uno recibe el mismo audio y nombra un idioma |
| ECAPA VoxLingua107 | Un modelo hecho solo para identificar idiomas, publicado por SpeechBrain, que conoce 107 |
| Las marcas de idioma de Cohere Transcribe 2.0 nano | El propio modelo de transcripción, que tiene una marca para cada idioma que conoce. El estudio puntuó esas marcas sobre 3 ventanas de 20 segundos con habla |
| El texto de Parakeet-TDT 0.6B v3 | Parakeet escribe el idioma que oye sin que se le indique. Después, un detector de texto limitado a los cinco idiomas lee el idioma en las primeras palabras de su texto |

Whisper large-v3 turbo no se midió como detector: los modelos Whisper pequeños ya identifican los cinco idiomas con 10 segundos de audio, y el modelo grande cuesta muchas veces más por fragmento.

## Cómo se midió

- **Fragmentos.** 20 fragmentos por idioma y por duración, de 3, 10 y 30 segundos, en español, portugués, francés, italiano e inglés. Se usaron fragmentos en catalán, alemán y gallego, tres idiomas ajenos a los cinco, en la misma cantidad: 480 fragmentos en total.
- **Abierto o limitado.** Cada detector se midió dos veces. *Abierto*, elige entre todos los idiomas que conoce. *Limitado*, solo puede elegir entre los cinco idiomas del estudio.
- **Cifra.** La proporción de los fragmentos en los cinco idiomas cuyo idioma nombró correctamente el detector.

## Aciertos según la duración del fragmento

Las tres primeras columnas corresponden al detector abierto y las tres siguientes al detector limitado a los cinco idiomas. *Tiempo por fragmento de 30 s* es lo que tarda el detector en responder para un fragmento de 30 segundos, con 8 hilos. *Memoria* es su memoria máxima y *Carga*, el tiempo que tarda en cargarse.

| Detector | 3 s | 10 s | 30 s | 3 s, solo los cinco idiomas | 10 s, solo los cinco idiomas | 30 s, solo los cinco idiomas | Tiempo por fragmento de 30 s | Memoria | Carga |
|---|---|---|---|---|---|---|---|---|---|
| ECAPA VoxLingua107 | 97.0 % | 100.0 % | 100.0 % | 98.0 % | 100.0 % | 100.0 % | 569 ms | 1.2 GB | 3.7 s |
| Whisper base | 98.0 % | 100.0 % | 100.0 % | 98.0 % | 100.0 % | 100.0 % | 308 ms | 0.8 GB | 6.0 s |
| Whisper medium | 99.0 % | 100.0 % | 100.0 % | 99.0 % | 100.0 % | 100.0 % | 1507 ms | 1.8 GB | 2.8 s |
| Whisper small | 99.0 % | 100.0 % | 100.0 % | 100.0 % | 100.0 % | 100.0 % | 593 ms | 1.0 GB | 1.5 s |
| Whisper tiny | 98.0 % | 100.0 % | 100.0 % | 99.0 % | 100.0 % | 100.0 % | 202 ms | 0.8 GB | 6.9 s |

- Con 10 segundos, todos los detectores aciertan en todos los fragmentos, abiertos o limitados. Escuchar 30 segundos no añade nada.
- Con 3 segundos aciertan en el 97 % al 99 % de los fragmentos, y hasta en el 100 % cuando están limitados.
- Los detectores no difieren en aciertos. Difieren en coste: Whisper tiny responde en 202 ms y Whisper medium en 1507 ms.

## Qué idiomas se confunden

La tabla cuenta, para Whisper tiny limitado a los cinco idiomas y fragmentos de 10 segundos, qué respondió el detector para cada idioma real. Cada fila contiene 20 fragmentos.

| Idioma real \ detectado | es | pt | fr | it | en | ca | de | gl |
|---|---|---|---|---|---|---|---|---|
| es | 20 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| pt | 0 | 20 | 0 | 0 | 0 | 0 | 0 | 0 |
| fr | 0 | 0 | 20 | 0 | 0 | 0 | 0 | 0 |
| it | 0 | 0 | 0 | 20 | 0 | 0 | 0 | 0 |
| en | 0 | 0 | 0 | 0 | 20 | 0 | 0 | 0 |
| ca | 19 | 0 | 0 | 0 | 1 | 0 | 0 | 0 |
| de | 0 | 0 | 0 | 0 | 20 | 0 | 0 | 0 |
| gl | 20 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |

Los cinco idiomas nunca se confunden entre sí. Un idioma ajeno a los cinco se asigna a su pariente más cercano entre ellos: el catalán y el gallego se identifican como español y el alemán como inglés. Un detector limitado a una lista no puede decir que un idioma no está en ella.

## Grabaciones completas

Una grabación es más larga que un fragmento, y sus primeros segundos pueden ser música o silencio. El estudio probó cinco formas de elegir qué escuchar en las diez grabaciones reales: los primeros 30 segundos, 3 ventanas, 6 ventanas, 6 ventanas limitadas a los cinco idiomas y 6 ventanas seguidas de un barrido. La tabla da los segundos que dedica cada detector a cada grabación con cada una de ellas.

| Detector | Primeros 30 s | 3 ventanas | 6 ventanas | 6 ventanas, solo los cinco idiomas | 6 ventanas más barrido |
|---|---|---|---|---|---|
| ECAPA VoxLingua107 | 0.6 s | 1.6 s | 3.3 s | 3.3 s | 3.2 s |
| Whisper base | 0.3 s | 0.8 s | 1.7 s | 1.7 s | 1.7 s |
| Whisper medium | 1.5 s | 4.6 s | 9.2 s | 9.2 s | 9.2 s |
| Whisper small | 0.6 s | 1.9 s | 3.9 s | 3.8 s | 3.7 s |
| Whisper tiny | 0.2 s | 0.6 s | 1.1 s | 1.1 s | 1.1 s |

Whisper medium cuesta unas ocho veces lo que cuesta Whisper tiny, en todas las estrategias. El estudio no publica en cifras la proporción de grabaciones que acierta cada estrategia, así que no se da aquí.

## Clases completas

Los fragmentos anteriores contienen habla limpia. Una clase real contiene además ruido, frases mal pronunciadas, acentos y tramos de uno o dos segundos, y el servicio nombra un idioma para cada uno. Por eso se midió de nuevo el motor con 27 clases grabadas, 7.8 horas y 4223 regiones; 17 de ellas se eligieron porque su transcripción tenía tramos en un idioma que nadie hablaba. Cada región se nombró cuatro veces: con Whisper tiny y con Cohere Transcribe, cada uno eligiendo entre todos sus idiomas y limitado al español, el inglés, el francés, el portugués y el italiano.

En 150 regiones, 8 minutos de habla, los cuatro no coincidieron o alguno nombró un idioma ajeno a los cinco. Whisper large-v3 turbo, limitado a los cinco idiomas, oyó enteras esas regiones e hizo de juez.

| Quién nombra el idioma | Regiones en un idioma que nadie hablaba | Regiones que difieren del juez | Habla que suman | Bucles de repetición que causaron |
|---|---|---|---|---|
| Whisper tiny, todos los idiomas | 31 | 113 | 385 s | 2 |
| Whisper tiny, cinco idiomas | 0 | 102 | 324 s | 1 |
| Cohere Transcribe, todos los idiomas | 5 | 55 | 108 s | 0 |
| Cohere Transcribe, cinco idiomas | 0 | 50 | 99 s | 0 |

- **Limitar los idiomas elimina los que nadie hablaba.** Eligiendo entre todos, una frase en español mal pronunciada se nombró árabe y se escribió en alfabeto árabe.
- **Cohere Transcribe difiere del juez la mitad de veces que Whisper tiny.** Whisper tiny nombró español un tramo en portugués con una confianza de 0.96; transcrito como español, cayó en un bucle de repetición.
- **El juez es un modelo, no una persona,** de la misma familia que Whisper tiny. Las regiones en las que los cuatro coincidieron no se juzgaron.

Cohere Transcribe tarda más. Véase [Medios sin idioma](page:studies/engine-efficiency#medios-sin-idioma).

## El idioma a partir del texto

Parakeet no necesita el idioma para transcribir. El estudio comprobó si el idioma puede leerse después en su texto, con un detector de texto limitado a los cinco idiomas, y cuántas palabras hacen falta.

| Palabras leídas | Grabaciones acertadas | Grabaciones |
|---|---|---|
| 5 | 9 | 10 |
| 10 | 10 | 10 |
| 25 | 10 | 10 |
| 50 | 10 | 10 |
| 100 | 10 | 10 |

Cinco palabras bastan para nueve de las diez grabaciones reales, y diez palabras para todas. Leer el texto lleva 2.2 ms por grabación y no ocupa ningún núcleo de la transcripción.

## Lo que respaldan las cifras

Las cifras respaldan las marcas de idioma del propio modelo de transcripción:

- Coincidieron con Whisper tiny en los 22 fragmentos de prueba en los que se comprobaron.
- Se puntúan mientras el modelo ya está cargado, así que no hay que mantener un segundo modelo en memoria ni se quita ningún núcleo a la transcripción.

Cuando hace falta otro detector, las cifras apuntan a Whisper tiny: tan exacto como los mayores a partir de 10 segundos, y el más barato. En los tramos cortos de las clases completas, las marcas de Cohere Transcribe aciertan más que Whisper tiny, así que este último es una elección de velocidad.

## Qué hace el servicio

| En el estudio | En el servicio |
|---|---|
| Las marcas de Cohere Transcribe identifican el idioma | Con el modelo predeterminado, el propio modelo identifica el idioma y no se carga nada más |
| Whisper tiny es tan exacto como los detectores mayores y el más barato | Junto a cualquier modelo principal que no sea Cohere Transcribe, el motor carga `whisper-tiny` para esta tarea. `ENGINE_LANGUAGE_MODEL` permite nombrar otro |
| 10 segundos bastan; 30 no añaden nada | El motor escucha los primeros 10 segundos de cada región. `LANGUAGE_SAMPLE_SECONDS` lo cambia |
| Un detector limitado acierta igual o más a menudo con fragmentos cortos | El motor deja que el modelo elija solo entre los idiomas que puede transcribir, o entre los que indica la solicitud |
| Eligiendo entre todos los idiomas, algunos tramos de una clase se nombran en idiomas que nadie habla | `LANGUAGE_CANDIDATES` da al motor los idiomas entre los que elegir cuando una solicitud no indica ninguno |
| Un idioma por grabación, a partir de 3 ventanas de 20 segundos | El servicio identifica el idioma de cada región, para que una grabación en varios idiomas se escriba en cada uno de ellos |

La última fila es una diferencia, no un resultado. El estudio nombró un idioma por grabación. El servicio nombra uno por región y contrasta con sus vecinas cada región de menos de 4 segundos. Los fragmentos del estudio no midieron ese comportamiento; [Clases completas](#clases-completas) sí. Véase [Idiomas y regiones](page:concepts/languages-and-regions).

> [!NOTE]
> Un detector limitado a una lista nombra el idioma más cercano de la lista para el habla en cualquier otro idioma. El habla en un idioma que la solicitud no indica se transcribe como uno de los idiomas indicados; no es un error.
