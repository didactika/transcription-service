---
title: Postman
summary: How to call the service from Postman by importing its OpenAPI document, setting the address and the key as collection variables and sending each of the main requests.
order: 80
---

Postman is a desktop and web application for sending HTTP requests by hand. This guide builds a collection for the service from its contract and walks through the main requests. A *collection* is a saved group of requests; a *collection variable* is a value every request of the collection can use, written `{{name}}`.

## What you need

| What | Where to get it |
|---|---|
| The OpenAPI document of the service | [OpenAPI document](asset:api/openapi.yaml), or `docs/api/openapi.yaml` in the repository |
| The address of the service | For a local installation, `http://localhost:3000` |
| A service key | See [Authentication](page:guides/authentication). For every request of this guide it needs `transcriptions:read`, `transcriptions:write` and `operations:read` |
| A medium at an HTTPS address the service may read | Its host must be in `MEDIA_ALLOWED_HOSTS` |

The repository also holds a ready collection generated from the same document, `docs/_assets/postman/transcription-service.postman_collection.json`. It has the two variables described below, `baseUrl` and `key`, and every example answer of the contract. Importing it is an alternative to steps 1 and 2.

## 1. Import the OpenAPI document

1. In Postman choose **Import**.
2. Select the file `openapi.yaml`.
3. When Postman asks how to import it, choose to create a **Postman Collection**.

Postman creates a collection named "Transcription service API" with one request per operation of the contract. Each request is named after the summary of its operation; how the requests are grouped in folders depends on the import settings of Postman.

| Request | Call |
|---|---|
| Ask for a transcription | `POST /v1/transcriptions` |
| List transcriptions, newest first | `GET /v1/transcriptions` |
| Read a transcription: status, history, languages and failure | `GET /v1/transcriptions/:uuid` |
| Cancel a transcription still being worked on | `DELETE /v1/transcriptions/:uuid` |
| Read the result in JSON, WebVTT, SubRip or plain text | `GET /v1/transcriptions/:uuid/result` |
| The languages the service transcribes, each with its model | `GET /v1/languages` |
| The capacity of the speech engine: slots, threads, batch size, memory and models | `GET /v1/operations/engine` |
| Work waiting and in progress, by job type | `GET /v1/operations/queue` |
| Metrics of the service | `GET /v1/operations/metrics` |
| The process is up | `GET /health/live` |
| The process can serve | `GET /health/ready` |

## 2. Set the address and the key

Open the collection and go to its **Variables** tab.

| Variable | Value | Meaning |
|---|---|---|
| `baseUrl` | `http://localhost:3000`, or the address of your deployment | Where the API answers. Create the variable if the import did not, and make sure the requests start with `{{baseUrl}}` |
| `key` | Your service key, `svk_…` | Add this variable. Keep its value out of shared workspaces |

Then go to the **Authorization** tab of the collection:

| Field | Value |
|---|---|
| Type | Bearer Token |
| Token | `{{key}}` |

Save the collection. Every request inherits this authorization, so the key is written in one place only. If a request shows its own authorization, set it to inherit from the parent.

## 3. Check the connection

Send **The process can serve** (`GET {{baseUrl}}/health/ready`). It needs no key.

```json
{ "status": "ok", "checks": { "database": "ok" } }
```

Then send **The capacity of the speech engine…** (`GET {{baseUrl}}/v1/operations/engine`). A `200` with the slots and the models confirms that the key works and that the engine is ready. A `401` means the key is wrong; a `503` with `engine_unavailable` means the engine is still loading its model.

## 4. Ask for a transcription

Open **Ask for a transcription** (`POST {{baseUrl}}/v1/transcriptions`). In the **Body** tab, as raw JSON:

```json
{
  "request": { "uuid": "5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11", "reference": "batch-2026-12/item-0042", "priority": "normal" },
  "media": { "url": "https://media.example.org/audio/lesson-01.m4a", "content_type": "audio/mp4" },
  "options": { "languages": [], "word_timestamps": false, "segmentation": { "max_chars": 84, "max_seconds": 6 } }
}
```

Replace `media.url` with the address of your medium and `request.uuid` with a new uuid; Postman writes one for you with `{{$guid}}`. Send.

The answer is `201 Created`:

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

Copy the `uuid` of the answer. To avoid copying it into every request, add a collection variable `uuid` with that value and use `{{uuid}}` as the value of the path variable `uuid` in the next requests.

Sending the same body again answers `200` with the same transcription: no new work is created.

## 5. Follow it

Open **Read a transcription…** (`GET {{baseUrl}}/v1/transcriptions/:uuid`). In the **Params** tab, set the path variable `uuid`. Send it every few seconds.

| `status` | Meaning |
|---|---|
| `queued`, `awaiting_media`, `preparing`, `prepared`, `transcribing`, `assembling` | In progress. While `transcribing`, `windows.done` of `windows.total` shows how far; `waiting_for` says what it waits for |
| `completed` | The result can be read |
| `rejected`, `failed` | `failure.reason_code` says why; `failure.side` says whether the medium (`requester`) or the service (`service`) has to change |

## 6. Read the result

Open **Read the result…** (`GET {{baseUrl}}/v1/transcriptions/:uuid/result`). Set the path variable `uuid` and, in **Params**, the query parameters:

| Parameter | Value | Answer |
|---|---|---|
| `format` | `json` | The whole result as JSON |
| `format` | `vtt` | WebVTT subtitles |
| `format` | `srt` | SubRip subtitles |
| `format` | `text` | The text alone |
| `words` | `true` | With `format=json`, adds the timed words when the request asked for them |

With `format=vtt` the answer is text:

```text
WEBVTT

00:00:01.200 --> 00:00:04.380
Bienvenidos a la primera sesión del curso.

00:00:04.600 --> 00:00:08.120
Hoy veremos cómo se organiza el material.
```

A `409` with `result_not_ready` means the transcription is not completed yet.

## 7. List and cancel

**List transcriptions, newest first** (`GET {{baseUrl}}/v1/transcriptions`) takes the query parameters `page`, `limit`, `cursor`, `status` and `reference`. Untick the ones you do not use, and never send `page` with `cursor`; the contract fills them with example values. The answer is HAL: `data`, `pagination` and `_links`.

**Cancel a transcription…** (`DELETE {{baseUrl}}/v1/transcriptions/:uuid`) answers `202` with the transcription in the status `canceled`. A transcription that had already ended stays as it is, with its result, and the answer shows it.

## 8. Look at the service

| Request | Shows |
|---|---|
| **The languages the service transcribes…** (`GET /v1/languages`) | Each language with its model |
| **Work waiting and in progress, by job type** (`GET /v1/operations/queue`) | Jobs by type and status |
| **Metrics of the service** (`GET /v1/operations/metrics`) | Messages, queue and calls to the engine in the last hour. Add the header `Accept: text/plain` for the Prometheus format |

## When a request fails

| Answer | Cause | What to do |
|---|---|---|
| `401 unauthorized` | The `key` variable is empty or wrong, or the request does not inherit the authorization | Check the variable and the Authorization tab |
| `403 insufficient_scope` | The key lacks the scope; `detail` names it | Use a key with that scope |
| `400 invalid_request` | The body or a parameter does not match the contract; `detail` names the field | Correct it. An example value left in a query parameter is a frequent cause |
| `404 not_found` | The path variable `uuid` is not a transcription of this key | Check the `uuid` |
| `422 media_host_not_allowed` | The address of the medium may not be read | Use HTTPS and a host of `MEDIA_ALLOWED_HOSTS` |
| No answer | `baseUrl` is wrong or the service is not running | Check `baseUrl` with the health request |
