---
title: Transcribir un medio
summary: Cada campo de una solicitud de transcripción, cómo debe ser la dirección del medio, cómo indicar los idiomas y cómo solicitar de nuevo sin riesgo.
order: 20
---

Una transcripción se solicita con una sola llamada, `POST /v1/transcriptions`, que necesita el ámbito `transcriptions:write`. El mismo cuerpo puede enviarse como una orden por el bus de mensajes: véase [Eventos y órdenes](page:guides/events-and-orders).

## La solicitud mínima

Solo la dirección del medio es obligatoria:

```bash
curl -H "authorization: Bearer svk_ingest.…" -H "content-type: application/json" \
  -X POST https://transcription.example.org/v1/transcriptions \
  -d '{ "media": { "url": "https://media.example.org/audio/lesson-01.m4a" } }'
```

La respuesta es `201 Created`, con la transcripción en el estado `queued`. Su `uuid` es el identificador que se usa en todas las llamadas posteriores.

## La solicitud completa

```json
{
  "request": {
    "uuid": "5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11",
    "reference": "batch-2026-12/item-0042",
    "priority": "normal"
  },
  "media": {
    "url": "https://media.example.org/audio/lesson-01.m4a",
    "content_type": "audio/mp4",
    "duration_seconds": 3605.2
  },
  "options": {
    "languages": [],
    "word_timestamps": false,
    "segmentation": { "max_chars": 84, "max_seconds": 6 }
  }
}
```

| Campo | Obligatorio | Valor | Significado |
|---|---|---|---|
| `request.uuid` | No | Un uuid | Identificador de la solicitud, elegido por usted. El servicio crea uno cuando se omite |
| `request.reference` | No | Texto, como máximo 200 caracteres | Un texto cualquiera suyo, que se devuelve sin cambios en cada respuesta y en cada evento. Sin secretos ni datos personales |
| `request.priority` | No | `high`, `normal` (por defecto) o `low` | Orden en la cola |
| `media.url` | Sí | Una dirección HTTPS, como máximo 4096 caracteres | Dónde está el medio |
| `media.content_type` | No | Texto, como máximo 255 caracteres | El tipo de medio, cuando se conoce |
| `media.duration_seconds` | No | Un número mayor que 0 | Una indicación. El servicio mide el medio por sí mismo |
| `options.languages` | No | Como máximo 16 códigos de idioma | Los idiomas que usted espera: véase más abajo |
| `options.word_timestamps` | No | `true` o `false` (por defecto) | Conservar el tiempo de cada palabra, para leerlo más tarde |
| `options.segmentation.max_chars` | No | De 10 a 1000 | Segmento más largo, en caracteres. Por defecto, `SEGMENT_MAX_CHARS` (84) |
| `options.segmentation.max_seconds` | No | Mayor que 0, hasta 60 | Segmento más largo, en segundos. Por defecto, `SEGMENT_MAX_SECONDS` (6) |
| `options.transcript_mode` | No | `verbatim` (por defecto) o `clean` | Estilo de la transcripción: vea más abajo |
| `options.region_max_seconds` | No | Mayor que 0; el modelo admite de 1 a 35 (Cohere Transcribe 2.0) o de 1 a 30 (los demás) | Tramo de habla más largo que se entrega al modelo de una vez: vea más abajo |

El cuerpo se comprueba de forma estricta: un campo que no está en esta tabla responde `400 invalid_request`.

## Una transcripción limpia y la longitud de los tramos

Dos opciones cambian cómo se transcribe el habla, no la forma del resultado:

- `transcript_mode`: `verbatim`, el valor por defecto, escribe lo que se dice, con muletillas, arranques en falso y repeticiones. `clean` los quita. Solo Cohere Transcribe 2.0, el modelo del servicio por defecto, escribe `clean`.
- `region_max_seconds`: el motor corta el habla en tramos de como máximo `REGION_MAX_SECONDS` (28 segundos) y entrega al modelo un tramo cada vez. Esta opción fija esa longitud para una transcripción. El modelo la acota según lo que escucha en un clip: de 1 a 35 segundos para Cohere Transcribe 2.0, de 1 a 30 para Whisper y los demás modelos.

Ambas sirven para transcribir de nuevo un medio cuya transcripción cayó en un bucle de repetición (un tramo indicado en `transcript.review` con `reason: repetition`): una transcripción `clean`, en tramos más cortos o más largos, da al modelo otro comienzo.

```json
{
  "request": { "reference": "batch-2026-12/item-0042-clean" },
  "media": { "url": "https://media.example.org/audio/lesson-01.m4a" },
  "options": { "languages": ["es"], "transcript_mode": "clean", "region_max_seconds": 20 }
}
```

Una opción que el modelo no admite nunca se ignora: el servicio responde `422 option_unsupported`, y `allowed` indica qué puede enviarse en su lugar. Las órdenes admiten también las dos opciones; un valor que el modelo no admite termina la solicitud con `transcription_failed` y `option_unsupported`, sin `allowed`.

## La dirección del medio

El propio motor lee el medio, con ffmpeg, desde la dirección que usted indica. Lee solo el audio; un vídeo nunca se descarga entero.

| La dirección debe | En caso contrario |
|---|---|
| Ser HTTPS | `422 media_host_not_allowed` |
| No llevar usuario ni contraseña (`https://user:pass@…`) | `422 media_host_not_allowed` |
| No ser una dirección privada ni la máquina local | `422 media_host_not_allowed` |
| Tener un host incluido en `MEDIA_ALLOWED_HOSTS`, cuando la lista no está vacía | `422 media_host_not_allowed` |
| Seguir siendo legible hasta que el plan haya leído el audio | La solicitud se rechaza con `media_access_denied` o `media_unreachable` |
| Apuntar a algo con una pista de audio que ffmpeg pueda leer | La solicitud se rechaza con `media_unsupported` |
| Durar como máximo `MAX_MEDIA_SECONDS` (12 horas por defecto) | La solicitud se rechaza con `media_too_long` |

Se acepta una dirección con una firma que caduca. El audio se lee durante el plan, y las ventanas trabajan con la copia que hay en la caché del motor. Si el motor pierde esa copia, por ejemplo porque se reinició, lee la dirección de nuevo. Por eso la opción segura es una dirección que siga siendo legible hasta que termine la solicitud.

Se acepta cualquier formato contenedor que ffmpeg lea, sea de audio o de vídeo.

> [!NOTE]
> El servicio olvida la dirección cuando la solicitud se completa, se rechaza, falla o se cancela. Solo se conserva y se muestra su host.

## Indicar los idiomas

| `options.languages` | Efecto | Cuándo usarlo |
|---|---|---|
| `[]` u omitido | El motor detecta el idioma de cada región entre todos los idiomas que transcribe | No se conoce el idioma |
| `["es"]` | Toda región se toma como español. No se detecta nada, lo que es más rápido | Se sabe que el medio tiene un solo idioma |
| `["es", "en"]` | El motor detecta, eligiendo solo entre estos | Se sabe qué idiomas pueden aparecer |

Los códigos de idioma se escriben en minúsculas, tal como los enumera `GET /v1/languages`. Véase [Idiomas y regiones](page:concepts/languages-and-regions) para saber cómo funciona la detección.

Indique un único idioma solo cuando esté seguro de él: el motor no lo comprueba y entrega cada región al modelo como si estuviera en ese idioma.

## Dar forma a los segmentos

Un *segmento* es un bloque de texto del resultado con su tiempo de inicio y de fin, la unidad de un subtítulo. `max_chars` y `max_seconds` fijan lo largo que puede ser. El servicio prefiere cortar al final de una frase, en una pausa de más de un segundo o en una coma, y usa los límites solo cuando una frase no cabe.

| Opción | Valor predeterminado | Intervalo | Efecto de un valor mayor |
|---|---|---|---|
| `max_chars` | 84 | De 10 a 1000 | Bloques de texto más largos, menos segmentos |
| `max_seconds` | 6 | Mayor que 0, hasta 60 | Segmentos que permanecen más tiempo en pantalla |

Los límites se aplican solo a esta solicitud. Los valores predeterminados del servicio son `SEGMENT_MAX_CHARS` y `SEGMENT_MAX_SECONDS`.

## Prioridad

Los trabajos de una solicitud `high` se toman antes que los de una `normal`, y estos antes que los de una `low`. La prioridad ordena la cola; no interrumpe el trabajo que ya ha empezado.

## Solicitar de nuevo sin riesgo

Elija usted mismo `request.uuid` y consérvelo. Así, si la llamada falla en la red y no sabe si llegó, puede enviarla de nuevo con el mismo `uuid`:

| Situación | Respuesta |
|---|---|
| La solicitud no existía | `201` con la solicitud nueva, `queued` |
| La solicitud ya existía y es suya | `200` con la solicitud tal como está ahora. No se crea trabajo nuevo |
| Otra identidad usó ese `uuid` | `409 request_uuid_taken` |
| El `uuid` perteneció a una solicitud que ya superó su retención | `409 request_uuid_expired` |

Una solicitud nunca se reinicia por solicitarla de nuevo con el mismo `uuid`. Para transcribir otra vez un medio cuya solicitud se rechazó o falló, envíe una solicitud nueva con un `uuid` nuevo.

## Respuestas

| Estado | Código | Significado |
|---|---|---|
| `201` | | Guardada y en cola |
| `200` | | El `request.uuid` ya existía |
| `400` | `invalid_request` | El cuerpo no cumple el contrato; `detail` nombra el campo |
| `401` | `unauthorized` | Sin credencial válida |
| `403` | `insufficient_scope` | A la credencial le falta `transcriptions:write` |
| `409` | `request_uuid_taken` | Otra identidad usó este `request.uuid` |
| `409` | `request_uuid_expired` | Este `request.uuid` perteneció a una transcripción que ya superó su retención; solicite con uno nuevo |
| `422` | `media_host_not_allowed` | No está permitido leer la dirección |
| `429` | `rate_limited` | Demasiadas peticiones desde esta identidad |

Siguiente: [Seguir y cancelar](page:guides/follow-and-cancel).
