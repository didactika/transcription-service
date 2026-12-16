---
title: Leer el resultado
summary: Los cuatro formatos de un resultado, cada campo del JSON, cómo se cortan los segmentos y se fijan sus tiempos, cómo comprobar la huella y cuánto tiempo se conserva un resultado.
order: 40
---

El resultado de una transcripción existe desde el momento en que su estado es `completed` hasta que termina su retención. Se lee con una sola llamada, que necesita el ámbito `transcriptions:read`:

```http
GET /v1/transcriptions/{uuid}/result?format=json&words=false
```

| Parámetro | Valores | Valor predeterminado | Significado |
|---|---|---|---|
| `format` | `json`, `vtt`, `srt`, `text` | `json` | El formato de la respuesta |
| `words` | `true`, `false` | `false` | Añadir al resultado JSON las palabras con sus tiempos |

## Los formatos

| `format` | Tipo de contenido | Qué es | Idiomas distintos del principal |
|---|---|---|---|
| `json` | `application/json` | Todo: idiomas, segmentos, huella, métricas y, si se piden, palabras | Cada uno de esos segmentos lleva `language` |
| `vtt` | `text/vtt` | Subtítulos WebVTT, el formato de los reproductores web | Marcados con `<lang>` |
| `srt` | `application/x-subrip` | Subtítulos SubRip, numerados | Sin marcar |
| `text` | `text/plain` | Solo el texto, un segmento por línea | Sin marcar |

### JSON

```bash
curl -H "$AUTH" "$TR/v1/transcriptions/17938d41-e758-4182-820d-b869657cb73d/result?words=true"
```

```json
{
  "request": { "uuid": "17938d41-e758-4182-820d-b869657cb73d", "reference": "batch-2026-12/item-0043" },
  "transcript": {
    "language": "es",
    "languages": [
      { "language": "es", "speech_seconds": 2496.3, "share": 0.8, "confidence": 0.96, "transcribed": true },
      { "language": "en", "speech_seconds": 624.1, "share": 0.2, "confidence": 0.93, "transcribed": true }
    ],
    "duration_seconds": 3410,
    "segment_count": 3,
    "sha256": "6e3c2615d7ac6821e878b472bbd01fbdf350d302b3f7dca64140033d524a103d",
    "bytes": 264,
    "review": [{ "start_ms": 1833400, "end_ms": 1845100, "reason": "repetition" }],
    "segments": [
      { "start_ms": 1200, "end_ms": 4380, "text": "Bienvenidos a la primera sesión del curso." },
      { "start_ms": 4600, "end_ms": 8120, "text": "Hoy veremos cómo se organiza el material." },
      { "start_ms": 8400, "end_ms": 11900, "text": "Let us start with the reading list.", "language": "en" }
    ],
    "words": [
      { "start_ms": 1250, "end_ms": 1900, "text": "Bienvenidos", "language": "es" },
      { "start_ms": 1900, "end_ms": 2050, "text": "a", "language": "es" }
    ]
  },
  "metrics": { "compute_ms": 87100, "models": { "es": "cohere-transcribe-2.0-nano", "en": "cohere-transcribe-2.0-nano" } },
  "expires_at": "2026-12-18T10:02:05.300Z"
}
```

| Campo | Significado |
|---|---|
| `request.uuid`, `request.reference` | La solicitud a la que pertenece el resultado |
| `transcript.language` | El idioma principal: el que tiene más segundos de habla. `null` cuando el medio no contiene habla |
| `transcript.languages` | Todos los idiomas encontrados. `transcribed: false` marca un idioma que ningún modelo cubre, cuya habla queda fuera |
| `transcript.duration_seconds` | Duración del medio |
| `transcript.segment_count` | Número de segmentos |
| `transcript.sha256`, `transcript.bytes` | Huella y tamaño de los segmentos: véase [Comprobar la huella](#comprobar-la-huella) |
| `transcript.segments` | Los segmentos, en orden |
| `transcript.review` | Tramos que quedaron fuera de los segmentos para que alguien los revise, cada uno con `start_ms`, `end_ms` y `reason`. `repetition`: el modelo de voz escribió ahí una y otra vez la misma palabra o frase, el motor decodificó el tramo de nuevo en dos partes y volvió a ocurrir, así que se descartaron sus palabras y se conservaron las de alrededor. Vacía si no quedó nada fuera; la transcripción se completa igualmente |
| `segments[].start_ms`, `end_ms` | Inicio y fin, en milisegundos desde el comienzo del medio |
| `segments[].text` | El texto |
| `segments[].language` | Presente solo cuando el segmento no está en el idioma principal |
| `transcript.words` | Las palabras con sus tiempos. Presente solo con `words=true` |
| `metrics.compute_ms` | Tiempo que el motor dedicó a las ventanas, en milisegundos |
| `metrics.models` | El modelo que transcribió cada idioma |
| `expires_at` | Cuándo se eliminará el resultado |

### WebVTT

```bash
curl -H "$AUTH" "$TR/v1/transcriptions/17938d41-e758-4182-820d-b869657cb73d/result?format=vtt"
```

```text
WEBVTT

00:00:01.200 --> 00:00:04.380
Bienvenidos a la primera sesión del curso.

00:00:04.600 --> 00:00:08.120
Hoy veremos cómo se organiza el material.

00:00:08.400 --> 00:00:11.900
<lang en>Let us start with the reading list.</lang>
```

Un segmento en un idioma distinto del principal se envuelve en una marca `<lang>` con su código de idioma, para que un reproductor o un lector de pantalla pueda tratarlo correctamente. Los caracteres `&`, `<` y `>` del texto se escriben como `&amp;`, `&lt;` y `&gt;`, como exige WebVTT.

### SubRip

```bash
curl -H "$AUTH" "$TR/v1/transcriptions/17938d41-e758-4182-820d-b869657cb73d/result?format=srt"
```

```text
1
00:00:01,200 --> 00:00:04,380
Bienvenidos a la primera sesión del curso.

2
00:00:04,600 --> 00:00:08,120
Hoy veremos cómo se organiza el material.

3
00:00:08,400 --> 00:00:11,900
Let us start with the reading list.
```

### Texto sin formato

```bash
curl -H "$AUTH" "$TR/v1/transcriptions/17938d41-e758-4182-820d-b869657cb73d/result?format=text"
```

```text
Bienvenidos a la primera sesión del curso.
Hoy veremos cómo se organiza el material.
Let us start with the reading list.
```

## Cómo se cortan los segmentos

Las palabras de todas las ventanas se ordenan por tiempo y se agrupan en segmentos según estas reglas, en este orden:

| Regla | Detalle |
|---|---|
| Un cambio de idioma cierra el segmento | Ningún segmento mezcla dos idiomas |
| Un segmento nunca supera `max_chars` caracteres ni `max_seconds` segundos | Cuando la palabra siguiente haría superar un límite, el segmento se cierra |
| Una pausa de más de un segundo entre dos palabras cierra el segmento | Un subtítulo no cubre el silencio |
| Cuando un segmento debe cerrarse, se corta después de su última coma, punto y coma o dos puntos, si hay alguno en sus dos últimos tercios | El resto inicia el segmento siguiente |
| Una palabra que termina una frase (`.`, `?`, `!`, `…`) cierra el segmento | Solo cuando el segmento ya contiene más de una cuarta parte de `max_chars`, para que las frases muy cortas queden juntas |

## Cómo se fijan los tiempos de los segmentos

| Regla | Motivo |
|---|---|
| Un segmento empieza 400 ms antes de su primera palabra | Los modelos tienden a marcar las palabras con un ligero retraso. En el estudio, los tiempos que el modelo predeterminado dio a los inicios de subtítulo diferían de la referencia en 446 ms constantes (mediana) |
| Un segmento nunca empieza antes de que termine el anterior | Los subtítulos no se solapan |
| Un segmento dura al menos un segundo cuando hay sitio antes del siguiente | Un subtítulo muy corto no puede leerse |
| Un segmento termina al menos 40 ms antes de que empiece el siguiente | Dos segmentos nunca se tocan |

Con el modelo `rumble-2-flash` los tiempos de las palabras son estimados, no medidos por el modelo: el motor reparte las palabras de cada región a lo largo de ella según su longitud. Los tiempos de los segmentos son entonces menos exactos.

## Las palabras con sus tiempos

Las palabras se conservan solo cuando la solicitud las pidió con `options.word_timestamps: true`. En ese caso las devuelve `words=true`:

| La solicitud pidió `word_timestamps` | `words=true` devuelve |
|---|---|
| Sí | `transcript.words`, cada palabra con su inicio, su fin y su idioma |
| No | Una lista `words` vacía |

Las palabras se leen solo a través de la API. Nunca viajan en los eventos.

## Comprobar la huella

`sha256` permite a un consumidor comprobar que los segmentos que tiene son exactamente los que produjo el servicio, también cuando llegaron en varios eventos. Es el SHA-256, en hexadecimal, del *JSON canónico* de los segmentos:

- un array de objetos;
- cada objeto con sus claves en el orden `start_ms`, `end_ms`, `text`, y `language` solo cuando el segmento lo tiene;
- sin espacios ni saltos de línea;
- codificado en UTF-8.

`bytes` es el tamaño de ese JSON.

```js
import { createHash } from "node:crypto";

function fingerprint(segments) {
  const canonical = segments.map((s) => ({
    start_ms: s.start_ms,
    end_ms: s.end_ms,
    text: s.text,
    ...(s.language === undefined ? {} : { language: s.language }),
  }));
  const json = JSON.stringify(canonical);
  return { sha256: createHash("sha256").update(json).digest("hex"), bytes: Buffer.byteLength(json) };
}
```

Para los tres segmentos del ejemplo anterior esto da `6e3c2615…a103d` y `264`.

## Un medio sin habla

Un medio en el que nadie habla se completa con normalidad:

```json
{
  "transcript": {
    "language": null,
    "languages": [],
    "duration_seconds": 184,
    "segment_count": 0,
    "sha256": "4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945",
    "bytes": 2,
    "review": [],
    "segments": []
  }
}
```

## Cuánto tiempo se conserva un resultado

Un resultado se conserva durante `RESULT_RETENTION_HOURS` desde que se completó la transcripción, 168 horas (siete días) por defecto. `expires_at` da el momento exacto. Cancelar una transcripción completada no borra su resultado.

## Respuestas

| Estado | Código | Significado |
|---|---|---|
| `200` | | El resultado |
| `400` | `invalid_request` | Un parámetro no es válido |
| `401` | `unauthorized` | Sin credencial válida |
| `403` | `insufficient_scope` | A la credencial le falta `transcriptions:read` |
| `404` | `not_found` | La transcripción no existe, o pertenece a otro solicitante |
| `409` | `result_not_ready` | La transcripción no está completada: todavía se está trabajando en ella, o se rechazó, falló o se canceló |
| `410` | `result_expired` | El resultado superó su retención y se eliminó |
| `429` | `rate_limited` | Demasiadas peticiones desde esta identidad |
