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
  "stage": null,
  "waiting_for": null,
  "media": { "host": "media.example.org", "content_type": "audio/mp4", "requests": 0, "attempt": 1 },
  "options": { "languages": [], "word_timestamps": false, "segmentation": { "max_chars": 84, "max_seconds": 6 } },
  "language": "es",
  "languages": [{ "language": "es", "speech_seconds": 3120.4, "share": 1, "confidence": 0.97, "transcribed": true }],
  "duration_seconds": 3605.2,
  "speech_seconds": 3120.4,
  "windows": { "total": 6, "done": 2, "running": 2 },
  "failure": null,
  "history": [
    { "status": "queued", "at": "2026-12-11T09:00:01.000Z" },
    { "status": "preparing", "at": "2026-12-11T09:00:01.200Z" },
    { "status": "prepared", "at": "2026-12-11T09:00:39.800Z" },
    { "status": "transcribing", "at": "2026-12-11T09:00:41.120Z" }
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
| `stage` | El paso dentro del estado, o `null`: `waiting_lane`, `reading`, `reading_again`, `retrying` |
| `waiting_for` | Qué espera, o `null` mientras se está haciendo algo por ella: `pipeline`, `requester`, `engine_lane`, `engine_busy`, `engine_outage`, `operator`, `window_slot` |
| `media.host` | El host de la dirección. La dirección en sí nunca se muestra |
| `media.requests` | Cuántas veces se pidió la dirección con `media_requested` |
| `media.attempt` | Cuántas veces empezó el motor a leer el medio, incluidas las lecturas repetidas tras perderlo |
| `options` | Las opciones con las que se hizo la solicitud |
| `language` | El idioma principal, una vez que el plan lo ha encontrado; `null` antes |
| `languages` | Todos los idiomas encontrados, el principal primero |
| `duration_seconds` | Duración del medio, una vez medida |
| `speech_seconds` | Segundos del medio en los que alguien habla |
| `windows` | Tareas: `done` y `running` de `total` |
| `failure` | Por qué se rechazó o falló, o `null` |
| `history` | Todos los estados por los que pasó la solicitud, con su hora y, cuando importa, su `reason` |
| `created_at` | Cuándo se guardó la solicitud |
| `started_at` | Cuándo empezó la primera ventana |
| `finished_at` | Cuándo se completó, se rechazó, falló o se canceló |

Todas las horas son las del reloj de la base de datos, en UTC.

## Los estados

| Estado | Qué ocurre | Final |
|---|---|---|
| `queued` | La solicitud espera su turno en la tubería | No |
| `awaiting_media` | Llegó su turno y se pidió la dirección de su medio (solo órdenes) | No |
| `preparing` | El motor lee el medio y localiza el habla y sus idiomas | No |
| `prepared` | El medio está dividido en ventanas; todavía no ha empezado ninguna | No |
| `transcribing` | Al menos una ventana ha empezado; las ventanas se transcriben en paralelo | No |
| `assembling` | Todas las ventanas están hechas; se forman los segmentos | No |
| `completed` | El resultado puede leerse | Sí |
| `rejected` | Algo del medio o de su dirección impide transcribirlo; solo el solicitante puede cambiarlo | Sí |
| `failed` | El servicio no pudo terminarla | Sí |
| `canceled` | Se canceló mientras se trabajaba en ella | Sí |

`stage` y `waiting_for` dan más detalle dentro de un estado, por ejemplo `waiting_for: engine_busy` mientras las ventanas esperan una ranura libre del motor. [Cómo funciona](page:concepts/how-it-works) explica cada valor.

Para esperar un resultado, consulte cada pocos segundos y deténgase en `completed`, `rejected`, `failed` o `canceled`. Un cliente que puede recibir eventos no necesita consultar: véase [Eventos y órdenes](page:guides/events-and-orders).

El avance durante `transcribing` es `windows.done / windows.total`; `windows.running` indica cuántas ventanas se están transcribiendo en ese momento. Las ventanas terminan en cualquier orden, de modo que la cifra avanza a saltos.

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
| `status` | Uno de los diez estados | Solo las transcripciones en ese estado |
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

Un *cursor* es una marca opaca del punto en que terminó una página. Para leer sin omitir ni repetir elementos cuando llegan transcripciones nuevas mientras se lee, envíe `cursor` en lugar de `page` (vacío en la primera llamada): la respuesta trae `pagination.nextCursor` y un enlace `next` hasta la última página. `page` junto con `cursor` responde `400`. Por cursor la lista se cuenta una sola vez, en su primera página, y `total` viaja en el cursor; una página por número salta todos los elementos anteriores, así que para recorrer listas largas es preferible el cursor.

La lista contiene solo sus propias transcripciones, salvo que su credencial tenga `transcriptions:read_all`.

## Cuando falla

```json
{
  "status": "rejected",
  "failure": {
    "reason_code": "media_access_denied",
    "message": "The address no longer gives access",
    "retryable": true,
    "attempts": 1,
    "side": "requester"
  }
}
```

| Campo | Significado |
|---|---|
| `reason_code` | Un código estable, que un programa puede comprobar con seguridad |
| `message` | Una frase para una persona |
| `retryable` | Si solicitar de nuevo, con un `request.uuid` nuevo y, si hace falta, una dirección nueva, puede funcionar |
| `attempts` | Cuántas veces se intentó el trabajo que falló |
| `side` | Quién tiene que actuar: `requester` para una solicitud `rejected`, `service` para una `failed` |

| `reason_code` | Qué ocurrió | Qué hacer |
|---|---|---|
| `media_host_not_allowed` | La dirección no es HTTPS, lleva credenciales, apunta a una red privada o a un host no permitido | Usar una dirección permitida |
| `media_access_denied` | La dirección ya no da acceso, por ejemplo porque su firma caducó | Solicitar de nuevo con una dirección nueva y un `request.uuid` nuevo |
| `media_unreachable` | No hay nada en la dirección, o no respondió tras varios intentos | Comprobar la dirección |
| `media_unsupported` | El archivo no tiene audio, o ffmpeg no puede leerlo | Usar otro archivo |
| `media_too_long` | El medio dura más que el límite del motor | Dividirlo |
| `language_unsupported` | Ningún idioma del habla tiene modelo | Nada; véase [Elegir un modelo](page:guides/choose-a-model) para añadir idiomas |
| `engine_unavailable` | El motor no respondió, o falló varias veces seguidas | Solicitar de nuevo más tarde; se avisó a los operadores |
| `engine_rejected` | El motor rechazó por no válida la llamada del servicio | Solicitar de nuevo más tarde; se avisó a los operadores |
| `event_too_large` | El resultado no puede dividirse en eventos del tamaño máximo que envía el servicio (`EVENT_MAX_BYTES`) | Pedir a los operadores que aumenten `EVENT_MAX_BYTES` y solicitar de nuevo |
| `retries_exhausted` | El trabajo se intentó tantas veces como se permite | Solicitar de nuevo más tarde; se avisó a los operadores |

Los seis primeros códigos dejan la solicitud `rejected` (`side: requester`); los cuatro últimos la dejan `failed` (`side: service`). El servicio no vuelve a intentar una solicitud rechazada o fallida. Envíe una solicitud nueva con un `request.uuid` nuevo.

## Cancelar

```bash
curl -H "$AUTH" -X DELETE $TR/v1/transcriptions/5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11
```

La respuesta es `202 Accepted`, con la transcripción tal como queda tras la llamada.

| Estado al cancelar | Efecto |
|---|---|
| `queued`, `awaiting_media`, `preparing`, `prepared`, `transcribing`, `assembling` | Pasa a `canceled`: los trabajos no empezados se omiten, se olvidan las ventanas y la dirección del medio, se cierran las llamadas al motor y se libera el audio que conserva el motor; se publica `transcription_canceled` |
| `completed`, `rejected`, `failed`, `canceled` | No cambia nada: la transcripción se queda como terminó, con su resultado, y la respuesta la muestra |

Un resultado se conserva hasta que termina su retención; cancelar no lo borra.

Una solicitud cancelada no puede iniciarse de nuevo. Envíe una solicitud nueva con un `request.uuid` nuevo.

Solo la identidad que pidió una transcripción puede cancelarla. Una transcripción de otro solicitante responde `404`, también a una credencial con `transcriptions:read_all`, que la lee pero no puede cancelarla. Cancelar dos veces, también a la vez, cancela una sola vez.

## Respuestas

| Estado | Código | Significado |
|---|---|---|
| `200` | | La transcripción o la página |
| `202` | | Cancelada, o la transcripción tal como terminó si ya había terminado |
| `400` | `invalid_request` | Un parámetro no es válido, por ejemplo un `uuid` que no es un uuid |
| `401` | `unauthorized` | Sin credencial válida |
| `403` | `insufficient_scope` | A la credencial le falta el ámbito |
| `404` | `not_found` | La transcripción no existe, o pertenece a otro solicitante |
| `429` | `rate_limited` | Demasiadas peticiones desde esta identidad |
