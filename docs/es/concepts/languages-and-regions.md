---
title: Idiomas y regiones
summary: Cómo el motor localiza el habla, la divide en regiones, identifica el idioma de cada región y qué hace con varios idiomas, con idiomas no admitidos o con idiomas indicados.
order: 20
---

Una grabación puede contener más de un idioma: una clase en español con citas en inglés, una mesa redonda en dos idiomas. Por eso el servicio nunca decide un único idioma para todo el medio. Decide el idioma de cada intervalo de habla.

## Localizar el habla

El motor lee primero el audio como sonido mono a 16 kHz. Después, un *detector de actividad de voz*, un modelo pequeño que distingue el habla del silencio, de la música y del ruido, marca dónde habla alguien. El motor usa Silero VAD para ello.

Cada intervalo de habla continua es una *región*. El detector cierra una región ante un silencio de medio segundo o más, mantiene 0.2 segundos de margen alrededor del habla y nunca crea una región de más de `REGION_MAX_SECONDS` (28 segundos por defecto), porque ese es el tramo más largo que un modelo de voz admite de una vez. Una solicitud por la API puede fijar otra longitud con `options.region_max_seconds`, dentro del clip del modelo: de 1 a 35 segundos para Cohere Transcribe 2.0, de 1 a 30 para los demás.

Todo lo que queda fuera de las regiones se ignora: el silencio, la música y los aplausos no se envían a los modelos. Un medio sin ninguna región se completa con un resultado vacío; no es un fallo.

## Identificar el idioma de cada región

Para cada región, el motor pregunta a un modelo qué idioma oye. Ese modelo es el *modelo de idiomas* del motor (véase [Modelos](page:concepts/models#el-modelo-de-idiomas)).

El modelo no escucha la región entera. Oye solo sus primeros `LANGUAGE_SAMPLE_SECONDS` (10 segundos por defecto). En el [estudio sobre identificación de idiomas](page:studies/language-identification), 10 segundos identificaron el idioma igual de bien que 30 segundos, con una fracción del trabajo.

El modelo responde con un idioma y una *confianza*, un número entre 0 y 1 que indica lo seguro que está. El motor solo le deja elegir entre los idiomas que indica la solicitud o, cuando no indica ninguno, entre los de `LANGUAGE_CANDIDATES`. Con esa variable vacía, puede elegir cualquier idioma que el motor sepa tanto identificar como transcribir.

## Suavizado de las regiones cortas

Una región muy corta, como una sola palabra extranjera o un nombre, no aporta sonido suficiente para identificar un idioma con fiabilidad. Sin corrección, podría partir una frase en tres segmentos en dos idiomas.

Por eso una región más corta que `LANGUAGE_MIN_SPAN_SECONDS` (4 segundos por defecto) se contrasta con sus vecinas:

| Situación de la región corta | Idioma que recibe |
|---|---|
| La región anterior y la posterior comparten idioma | Ese idioma |
| Su propio idioma es el de una de sus vecinas | Lo conserva: empieza o termina una serie de ese idioma |
| Sus vecinas difieren de ella y entre sí | El idioma de la vecina más larga |
| No tiene vecinas | Conserva el suyo |

Asigne `0` a `LANGUAGE_MIN_SPAN_SECONDS` para desactivar el suavizado.

## Varios idiomas en un medio

El plan suma los segundos de habla de cada idioma. El resultado de esa suma figura en la solicitud y en el evento `language_detected`:

```json
{
  "language": "es",
  "languages": [
    { "language": "es", "speech_seconds": 2496.3, "share": 0.8, "confidence": 0.96, "transcribed": true },
    { "language": "en", "speech_seconds": 624.1, "share": 0.2, "confidence": 0.93, "transcribed": true }
  ]
}
```

| Campo | Significado |
|---|---|
| `language` | El *idioma principal*: el que tiene más segundos de habla |
| `languages` | Todos los idiomas encontrados, el principal primero |
| `speech_seconds` | Segundos de habla en ese idioma |
| `share` | Parte del habla en ese idioma, de 0 a 1 |
| `confidence` | Confianza media de sus regiones, ponderada por su duración |
| `transcribed` | Si un modelo del motor transcribe ese idioma |

Cada región la transcribe el modelo de su propio idioma. Cuando se ensambla el resultado, un segmento se cierra cada vez que cambia el idioma, de modo que ningún segmento mezcla dos idiomas. Un segmento en un idioma distinto del principal lleva su propio campo `language`, y en WebVTT va envuelto en una marca `<lang>`. Véase [Leer el resultado](page:guides/read-the-result).

## Idiomas sin modelo

El motor transcribe los idiomas de su modelo principal más los idiomas dirigidos por ruta a otros modelos. `GET /v1/languages` los enumera.

| Caso | Qué ocurre |
|---|---|
| Un idioma secundario no tiene modelo | Sus regiones quedan fuera de las ventanas y de los segmentos. El idioma sigue figurando en la lista, con `transcribed: false` |
| Ningún idioma del habla tiene modelo | La solicitud se rechaza con `language_unsupported`, que no merece un reintento |

Téngase en cuenta que el modelo de idiomas solo elige entre los idiomas que el motor transcribe. Por tanto, al habla en un idioma ajeno a ese conjunto se le suele asignar el idioma más próximo que el motor conoce, en lugar de notificarse como no admitido. `transcribed: false` aparece sobre todo cuando la solicitud indica un idioma para el que el motor no tiene modelo.

## Cuando la solicitud indica los idiomas

`options.languages` permite al solicitante indicar qué cabe esperar.

| `options.languages` | Qué hace el motor |
|---|---|
| Vacío u omitido | Detecta entre los idiomas de `LANGUAGE_CANDIDATES`, o entre todos los que puede identificar y transcribir cuando esa variable está vacía |
| Un idioma | Lo da por cierto para todas las regiones. No se detecta nada, lo que es más rápido, y toda confianza es 1 |
| Varios idiomas | Detecta, pero elige solo entre ellos |

Indicar los idiomas es la mejor protección contra las confusiones entre idiomas próximos. En el estudio, un detector limitado al español, el portugués, el francés, el italiano y el inglés dio el habla en catalán y en gallego por español, y el habla en alemán por inglés, porque eran las opciones más próximas que tenía permitidas.

Cuando el solicitante no conoce el idioma pero quien opera el servicio sabe en qué idiomas están los medios, `LANGUAGE_CANDIDATES` da esa lista al motor. Elegir entre todos tiene un coste: con ruido, una frase mal pronunciada o un acento, el modelo puede nombrar un idioma que nadie habla en el medio, y entonces escribe ese tramo en ese idioma e incluso en otro alfabeto. Véase [Clases completas](page:studies/language-identification#clases-completas).

## Ajustes

| Variable del motor | Valor predeterminado | Efecto |
|---|---|---|
| `REGION_MAX_SECONDS` | `28` | Región más larga |
| `LANGUAGE_CANDIDATES` | vacío | Idiomas entre los que elegir cuando la solicitud no indica ninguno |
| `LANGUAGE_SAMPLE_SECONDS` | `10` | Segundos de cada región que se oyen para identificar su idioma |
| `LANGUAGE_MIN_SPAN_SECONDS` | `4` | Las regiones más cortas que este valor toman el idioma de su entorno |
| `ENGINE_LANGUAGE_MODEL` | depende del modelo principal | El modelo que identifica los idiomas |
