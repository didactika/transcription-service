---
title: Seguir y cancelar
summary: Cómo leer el estado, el avance y el historial de una transcripción, listar transcripciones con filtros y páginas, entender un fallo y cancelar.
order: 30
---

Una vez solicitada una transcripción, tres llamadas indican cómo va y una la detiene. Leer necesita el ámbito `transcriptions:read`; cancelar necesita `transcriptions:write`.

Los ejemplos usan estas dos variables del shell:

```bash
export TR=https://transcription.example.org
export AUTH="authorization: Bearer svk_ingest.…"
```

## Leer una transcripción

```bash
curl -H "$AUTH" $TR/v1/transcriptions/5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11
```

```json
{
  "uuid": "5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11",
  "reference": "batch-2026-12/item-0042",
  "priority": "normal",
  "source": "api",
  "status": "transcribing",
  "media": { "host": "media.example.org", "content_type": "audio/mp4" },
  "options": { "languages": [], "word_timestamps": false, "segmentation": { "max_chars": 84, "max_seconds": 6 } },
  "language": "es",
  "languages": [{ "language": "es", "speech_seconds": 3120.4, "share": 1, "confidence": 0.97, "transcribed": true }],
  "duration_seconds": 3605.2,
  "speech_seconds": 3120.4,
  "windows": { "total": 6, "done": 2 },
  "failure": null,
  "history": [
    { "status": "queued", "at": "2026-12-11T09:00:01.000Z" },
    { "status": "planning", "at": "2026-12-11T09:00:01.200Z" },
    { "status": "transcribing", "at": "2026-12-11T09:00:39.800Z" }
  ],
  "created_at": "2026-12-11T09:00:01.000Z",
  "started_at": "2026-12-11T09:00:41.120Z",
  "finished_at": null
}
```

| Campo | Significado |
|---|---|
| `uuid` | El `request.uuid` |
| `reference` | Su texto, o `null` |
| `priority` | `high`, `normal` o `low` |
| `source` | `api` cuando se solicitó a través de la API, `order` cuando llegó desde el bus de mensajes |
| `status` | Dónde está la solicitud: véase la tabla siguiente |
| `media.host` | El host de la dirección. La dirección en sí nunca se muestra |
| `options` | Las opciones con las que se hizo la solicitud |
| `language` | El idioma principal, una vez que el plan lo ha encontrado; `null` antes |
| `languages` | Todos los idiomas encontrados, el principal primero |
| `duration_seconds` | Duración del medio, una vez medida |
| `speech_seconds` | Segundos del medio en los que alguien habla |
| `windows` | Tareas: `done` de `total` |
| `failure` | Por qué falló, o `null` |
| `history` | Todos los estados por los que pasó la solicitud, con su hora |
| `created_at` | Cuándo se guardó la solicitud |
| `started_at` | Cuándo empezó la primera ventana |
| `finished_at` | Cuándo se completó, falló o se canceló |

Todas las horas son las del reloj de la base de datos, en UTC.

## Los estados

| Estado | Qué ocurre | Final |
|---|---|---|
| `queued` | La solicitud espera a un worker | No |
| `planning` | El motor lee el audio y localiza el habla y sus idiomas | No |
| `transcribing` | Las ventanas se transcriben en paralelo | No |
| `assembling` | Se forman los segmentos | No |
| `completed` | El resultado puede leerse | Sí |
| `failed` | No pudo completarse | Sí |
| `canceled` | Se canceló | Sí |

Para esperar un resultado, consulte cada pocos segundos y deténgase en `completed`, `failed` o `canceled`. Un cliente que puede recibir eventos no necesita consultar: véase [Eventos y órdenes](page:guides/events-and-orders).

El avance durante `transcribing` es `windows.done / windows.total`. Las ventanas terminan en cualquier orden, de modo que la cifra avanza a saltos.

## Listar transcripciones

```bash
curl -H "$AUTH" "$TR/v1/transcriptions?status=completed&limit=50"
curl -H "$AUTH" "$TR/v1/transcriptions?reference=batch-2026-12/item-0042"
```

| Parámetro | Valor | Significado |
|---|---|---|
| `page` | Desde 1, por defecto 1 | La página |
| `limit` | De 1 a 200, por defecto 50 | Tamaño de la página |
| `cursor` | El `pagination.nextCursor` de la respuesta anterior | Página siguiente, leída por cursor en lugar de por página |
| `status` | Uno de los siete estados | Solo las transcripciones en ese estado |
| `reference` | Texto, como máximo 200 caracteres | Solo las transcripciones con exactamente esa `request.reference` |

La respuesta es HAL, como la escribe @didactika/prisma-autoread: `data`, las transcripciones de la más reciente a la más antigua; `pagination`; y `_links`:

```json
{
  "data": [
    {
      "uuid": "5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11",
      "reference": "batch-2026-12/item-0042",
      "status": "completed"
    }
  ],
  "pagination": { "page": 1, "limit": 50, "total": 1, "totalPages": 1, "hasNext": false, "hasPrev": false },
  "_links": {
    "self": { "href": "https://transcription.example.org/v1/transcriptions?reference=batch-2026-12/item-0042" },
    "first": { "href": "https://transcription.example.org/v1/transcriptions?reference=batch-2026-12/item-0042&page=1&limit=50" },
    "last": { "href": "https://transcription.example.org/v1/transcriptions?reference=batch-2026-12/item-0042&page=1&limit=50" }
  }
}
```

Cada elemento tiene todos los campos de una transcripción; el ejemplo muestra solo tres. `pagination` tiene `page`, `limit`, `total`, `totalPages`, `hasNext` y `hasPrev`. Para leerlo todo, siga `_links.next` hasta que desaparezca, o pida cualquier página con `page`; los enlaces conservan los filtros.

Un *cursor* es una marca opaca del punto en que terminó una página. Para leer sin omitir ni repetir elementos cuando llegan transcripciones nuevas mientras se lee, envíe `cursor` en lugar de `page` (vacío en la primera llamada): la respuesta trae `pagination.nextCursor` y un enlace `next` hasta la última página. `page` junto con `cursor` responde `400`.

La lista contiene solo sus propias transcripciones, salvo que su credencial tenga `transcriptions:read_all`.

## Cuando falla

```json
{
  "status": "failed",
  "failure": {
    "reason_code": "media_access_denied",
    "message": "The address no longer gives access",
    "retryable": true,
    "attempts": 1
  }
}
```

| Campo | Significado |
|---|---|
| `reason_code` | Un código estable, que un programa puede comprobar con seguridad |
| `message` | Una frase para una persona |
| `retryable` | Si solicitar de nuevo, con un `request.uuid` nuevo y, si hace falta, una dirección nueva, puede funcionar |
| `attempts` | Cuántas veces se intentó el trabajo que falló |

| `reason_code` | Qué ocurrió | Qué hacer |
|---|---|---|
| `media_host_not_allowed` | La dirección no es HTTPS, lleva credenciales, apunta a una red privada o a un host no permitido | Usar una dirección permitida |
| `media_access_denied` | La dirección ya no da acceso, por ejemplo porque su firma caducó | Solicitar de nuevo con una dirección nueva y un `request.uuid` nuevo |
| `media_unreachable` | No hay nada en la dirección, o no respondió tras varios intentos | Comprobar la dirección |
| `media_unsupported` | El archivo no tiene audio, o ffmpeg no puede leerlo | Usar otro archivo |
| `media_too_long` | El medio dura más que el límite del motor | Dividirlo |
| `language_unsupported` | Ningún idioma del habla tiene modelo | Nada; véase [Elegir un modelo](page:guides/choose-a-model) para añadir idiomas |
| `engine_unavailable`, `retries_exhausted` | El motor falló varias veces seguidas | Solicitar de nuevo más tarde; se avisó a los operadores |

El servicio no vuelve a intentar una solicitud fallida. Envíe una solicitud nueva con un `request.uuid` nuevo.

## Cancelar

```bash
curl -H "$AUTH" -X DELETE $TR/v1/transcriptions/5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11
```

La respuesta es `202 Accepted`, con la transcripción en el estado `canceled`.

| Estado al cancelar | Efecto |
|---|---|
| `queued`, `planning`, `transcribing`, `assembling` | Las ventanas no empezadas se omiten; las palabras ya transcritas y el audio que conserva el motor se eliminan |
| `completed` | Se borra el resultado |
| `failed` | Se borra lo que quedara |
| `canceled` | No cambia nada |

Cancelar es también la forma de borrar un resultado antes de que termine su retención. Tras una cancelación, `GET …/result` responde `409 result_not_ready`.

Una solicitud cancelada no puede iniciarse de nuevo. Envíe una solicitud nueva con un `request.uuid` nuevo.

## Respuestas

| Estado | Código | Significado |
|---|---|---|
| `200` | | La transcripción o la página |
| `202` | | Cancelada |
| `400` | `invalid_request` | Un parámetro no es válido, por ejemplo un `uuid` que no es un uuid |
| `401` | `unauthorized` | Sin credencial válida |
| `403` | `insufficient_scope` | A la credencial le falta el ámbito |
| `404` | `not_found` | La transcripción no existe, o pertenece a otro solicitante |
| `429` | `rate_limited` | Demasiadas peticiones desde esta identidad |
