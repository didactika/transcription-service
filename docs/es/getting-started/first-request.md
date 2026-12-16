---
title: Primera solicitud
summary: De un servicio en marcha a una transcripción que se puede leer, con curl, en cuatro pasos.
order: 30
---

Esta página transcribe un medio de principio a fin. Supone que el servicio funciona como se describe en [Instalación](page:getting-started/installation) y que el host de su medio figura en `MEDIA_ALLOWED_HOSTS`.

Los ejemplos usan direcciones e identificadores inventados. Sustitúyalos por los suyos.

## 1. Disponer de una clave

Cada llamada lleva una credencial en la cabecera `Authorization`. Use la clave que se imprimió al instalar el servicio, o cree otra:

```bash
docker compose run --rm --no-deps --entrypoint node api dist/main.keys.js \
  --id ingest --scopes transcriptions:read,transcriptions:write
```

Añada la entrada impresa a la lista `keys` de `secrets/keys.json`. El servicio vuelve a leer el archivo en un plazo de 30 segundos; no hace falta reiniciar.

Defina dos variables en el shell para que los comandos siguientes sean cortos:

```bash
export TR=http://localhost:3000
export AUTH="authorization: Bearer svk_ingest.…"
```

## 2. Solicitar la transcripción

```bash
curl -H "$AUTH" -H "content-type: application/json" -X POST $TR/v1/transcriptions -d '{
  "request": { "uuid": "5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11", "reference": "batch-2026-12/item-0042", "priority": "normal" },
  "media": { "url": "https://media.example.org/audio/lesson-01.m4a", "content_type": "audio/mp4" },
  "options": { "languages": [], "word_timestamps": false, "segmentation": { "max_chars": 84, "max_seconds": 6 } }
}'
```

Solo `media.url` es obligatorio. `request.uuid` es un identificador que usted elige; si se omite, el servicio crea uno y lo devuelve.

La respuesta es `201 Created`, con la transcripción en el estado `queued`:

```json
{
  "uuid": "5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11",
  "reference": "batch-2026-12/item-0042",
  "priority": "normal",
  "source": "api",
  "status": "queued",
  "stage": null,
  "waiting_for": "pipeline",
  "media": { "host": "media.example.org", "content_type": "audio/mp4", "requests": 0, "attempt": 0 },
  "options": { "languages": [], "word_timestamps": false, "segmentation": { "max_chars": 84, "max_seconds": 6 } },
  "language": null,
  "languages": [],
  "duration_seconds": null,
  "speech_seconds": null,
  "windows": { "total": 0, "done": 0, "running": 0 },
  "failure": null,
  "history": [{ "status": "queued", "at": "2026-12-11T09:00:01.000Z" }],
  "created_at": "2026-12-11T09:00:01.000Z",
  "started_at": null,
  "finished_at": null
}
```

Si la respuesta es `422` con el código `media_host_not_allowed`, el host de la dirección no está en `MEDIA_ALLOWED_HOSTS`, o la dirección no es HTTPS.

## 3. Seguirla

```bash
curl -H "$AUTH" $TR/v1/transcriptions/5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11
```

`status` pasa por `queued`, `preparing`, `prepared`, `transcribing` y `assembling`. Mientras es `transcribing`, `windows.done` y `windows.running` de `windows.total` muestran el avance, y `waiting_for` indica qué espera la transcripción cuando no se está haciendo nada por ella ([Cómo funciona](page:concepts/how-it-works) enumera todos los valores). Consulte de nuevo cada pocos segundos hasta que el estado sea `completed`:

```json
{
  "uuid": "5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11",
  "reference": "batch-2026-12/item-0042",
  "priority": "normal",
  "source": "api",
  "status": "completed",
  "stage": null,
  "waiting_for": null,
  "media": { "host": "media.example.org", "content_type": "audio/mp4", "requests": 0, "attempt": 1 },
  "options": { "languages": [], "word_timestamps": false, "segmentation": { "max_chars": 84, "max_seconds": 6 } },
  "language": "es",
  "languages": [{ "language": "es", "speech_seconds": 3120.4, "share": 1, "confidence": 0.97, "transcribed": true }],
  "duration_seconds": 3605.2,
  "speech_seconds": 3120.4,
  "windows": { "total": 6, "done": 6, "running": 0 },
  "failure": null,
  "history": [
    { "status": "queued", "at": "2026-12-11T09:00:01.000Z" },
    { "status": "preparing", "at": "2026-12-11T09:00:01.200Z" },
    { "status": "prepared", "at": "2026-12-11T09:00:39.800Z" },
    { "status": "transcribing", "at": "2026-12-11T09:00:41.120Z" },
    { "status": "assembling", "at": "2026-12-11T09:02:17.300Z" },
    { "status": "completed", "at": "2026-12-11T09:02:17.520Z" }
  ],
  "created_at": "2026-12-11T09:00:01.000Z",
  "started_at": "2026-12-11T09:00:41.120Z",
  "finished_at": "2026-12-11T09:02:17.520Z"
}
```

Si el estado es `rejected` (algo del medio o de su dirección) o `failed` (el servicio no pudo terminarla), `failure.reason_code` indica el motivo. [Errores](page:reference/errors) enumera todos los códigos.

## 4. Leer el resultado

Como subtítulos en WebVTT:

```bash
curl -H "$AUTH" "$TR/v1/transcriptions/5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11/result?format=vtt"
```

```text
WEBVTT

00:00:01.200 --> 00:00:04.380
Bienvenidos a la primera sesión del curso.

00:00:04.600 --> 00:00:08.120
Hoy veremos cómo se organiza el material.
```

O como JSON, que es el formato predeterminado:

```bash
curl -H "$AUTH" "$TR/v1/transcriptions/5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11/result"
```

```json
{
  "request": { "uuid": "5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11", "reference": "batch-2026-12/item-0042" },
  "transcript": {
    "language": "es",
    "languages": [{ "language": "es", "speech_seconds": 3120.4, "share": 1, "confidence": 0.97, "transcribed": true }],
    "duration_seconds": 3605.2,
    "segment_count": 2,
    "sha256": "812a1ae9a82f314f31a0a65ff30d265ae94acc2ba73964b1b976e6d6cd0a4acb",
    "bytes": 170,
    "segments": [
      { "start_ms": 1200, "end_ms": 4380, "text": "Bienvenidos a la primera sesión del curso." },
      { "start_ms": 4600, "end_ms": 8120, "text": "Hoy veremos cómo se organiza el material." }
    ]
  },
  "metrics": { "compute_ms": 87100, "models": { "es": "cohere-transcribe-2.0-nano" } },
  "expires_at": "2026-12-18T09:02:17.520Z"
}
```

Un resultado que se solicita antes de que la transcripción esté completada responde `409` con el código `result_not_ready`.

## Siguientes pasos

- [Transcribir un medio](page:guides/transcribe-a-medium) explica cada opción de la solicitud.
- [Leer el resultado](page:guides/read-the-result) explica cada formato.
- [Eventos y órdenes](page:guides/events-and-orders) muestra cómo solicitar y recibir el resultado a través del bus de mensajes.
