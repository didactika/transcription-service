---
title: Postman
summary: Cómo llamar al servicio desde Postman importando su documento OpenAPI, definiendo la dirección y la clave como variables de colección y enviando cada una de las peticiones principales.
order: 80
---

Postman es una aplicación de escritorio y web para enviar peticiones HTTP a mano. Esta guía construye una colección para el servicio a partir de su contrato y recorre las peticiones principales. Una *colección* es un grupo guardado de peticiones; una *variable de colección* es un valor que pueden usar todas las peticiones de la colección y que se escribe `{{name}}`.

## Qué necesita

| Qué | Dónde obtenerlo |
|---|---|
| El documento OpenAPI del servicio | [Documento OpenAPI](asset:api/openapi.yaml), o `docs/api/openapi.yaml` en el repositorio |
| La dirección del servicio | Para una instalación local, `http://localhost:3000` |
| Una clave de servicio | Véase [Autenticación](page:guides/authentication). Para todas las peticiones de esta guía necesita `transcriptions:read`, `transcriptions:write` y `operations:read` |
| Un medio en una dirección HTTPS que el servicio pueda leer | Su host debe estar en `MEDIA_ALLOWED_HOSTS` |

El repositorio contiene además una colección preparada, generada a partir del mismo documento: `docs/_assets/postman/transcription-service.postman_collection.json`. Tiene las dos variables que se describen más abajo, `baseUrl` y `key`, y todas las respuestas de ejemplo del contrato. Importarla es una alternativa a los pasos 1 y 2.

## 1. Importar el documento OpenAPI

1. En Postman, elija **Import**.
2. Seleccione el archivo `openapi.yaml`.
3. Cuando Postman pregunte cómo importarlo, elija crear una **Postman Collection**.

Postman crea una colección llamada «Transcription service API» con una petición por cada operación del contrato. Cada petición recibe como nombre el resumen de su operación, en inglés; cómo se agrupan las peticiones en carpetas depende de los ajustes de importación de Postman.

| Petición | Llamada |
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

## 2. Definir la dirección y la clave

Abra la colección y vaya a su pestaña **Variables**.

| Variable | Valor | Significado |
|---|---|---|
| `baseUrl` | `http://localhost:3000`, o la dirección de su despliegue | Dónde responde la API. Cree la variable si la importación no la creó, y compruebe que las peticiones empiezan por `{{baseUrl}}` |
| `key` | Su clave de servicio, `svk_…` | Añada esta variable. Mantenga su valor fuera de los espacios de trabajo compartidos |

Después vaya a la pestaña **Authorization** de la colección:

| Campo | Valor |
|---|---|
| Type | Bearer Token |
| Token | `{{key}}` |

Guarde la colección. Todas las peticiones heredan esta autorización, de modo que la clave se escribe en un solo lugar. Si una petición muestra su propia autorización, configúrela para que herede la del elemento superior.

## 3. Comprobar la conexión

Envíe **The process can serve** (`GET {{baseUrl}}/health/ready`). No necesita clave.

```json
{ "status": "ok", "checks": { "database": "ok" } }
```

Después envíe **The capacity of the speech engine…** (`GET {{baseUrl}}/v1/operations/engine`). Un `200` con las ranuras y los modelos confirma que la clave funciona y que el motor está listo. Un `401` significa que la clave es incorrecta; un `503` con `engine_unavailable` significa que el motor todavía está cargando su modelo.

## 4. Solicitar una transcripción

Abra **Ask for a transcription** (`POST {{baseUrl}}/v1/transcriptions`). En la pestaña **Body**, como JSON sin formato:

```json
{
  "request": { "uuid": "5b0c9a52-7f1e-4c58-9d0a-2f6f3f1f8a11", "reference": "batch-2026-12/item-0042", "priority": "normal" },
  "media": { "url": "https://media.example.org/audio/lesson-01.m4a", "content_type": "audio/mp4" },
  "options": { "languages": [], "word_timestamps": false, "segmentation": { "max_chars": 84, "max_seconds": 6 } }
}
```

Sustituya `media.url` por la dirección de su medio y `request.uuid` por un uuid nuevo; Postman genera uno con `{{$guid}}`. Envíe la petición.

La respuesta es `201 Created`:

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

Copie el `uuid` de la respuesta. Para no tener que copiarlo en cada petición, añada una variable de colección `uuid` con ese valor y use `{{uuid}}` como valor de la variable de ruta `uuid` en las peticiones siguientes.

Si se envía de nuevo el mismo cuerpo, la respuesta es `200` con la misma transcripción: no se crea trabajo nuevo.

## 5. Seguirla

Abra **Read a transcription…** (`GET {{baseUrl}}/v1/transcriptions/:uuid`). En la pestaña **Params**, defina la variable de ruta `uuid`. Envíe la petición cada pocos segundos.

| `status` | Significado |
|---|---|
| `queued`, `awaiting_media`, `preparing`, `prepared`, `transcribing`, `assembling` | En curso. Durante `transcribing`, `windows.done` de `windows.total` muestra el avance; `waiting_for` indica qué espera |
| `completed` | El resultado puede leerse |
| `rejected`, `failed` | `failure.reason_code` indica el motivo; `failure.side` indica si tiene que cambiar el medio (`requester`) o el servicio (`service`) |

## 6. Leer el resultado

Abra **Read the result…** (`GET {{baseUrl}}/v1/transcriptions/:uuid/result`). Defina la variable de ruta `uuid` y, en **Params**, los parámetros de consulta:

| Parámetro | Valor | Respuesta |
|---|---|---|
| `format` | `json` | El resultado completo en JSON |
| `format` | `vtt` | Subtítulos WebVTT |
| `format` | `srt` | Subtítulos SubRip |
| `format` | `text` | Solo el texto |
| `words` | `true` | Con `format=json`, añade las palabras con sus tiempos cuando la solicitud las pidió |

Con `format=vtt` la respuesta es texto:

```text
WEBVTT

00:00:01.200 --> 00:00:04.380
Bienvenidos a la primera sesión del curso.

00:00:04.600 --> 00:00:08.120
Hoy veremos cómo se organiza el material.
```

Un `409` con `result_not_ready` significa que la transcripción todavía no se ha completado.

## 7. Listar y cancelar

**List transcriptions, newest first** (`GET {{baseUrl}}/v1/transcriptions`) acepta los parámetros de consulta `page`, `limit`, `cursor`, `status` y `reference`. Desmarque los que no use y no envíe nunca `page` junto con `cursor`; el contrato los rellena con valores de ejemplo. La respuesta es HAL: `data`, `pagination` y `_links`.

**Cancel a transcription…** (`DELETE {{baseUrl}}/v1/transcriptions/:uuid`) responde `202` con la transcripción en el estado `canceled`. Una transcripción que ya había terminado se queda como está, con su resultado, y la respuesta la muestra.

## 8. Consultar el servicio

| Petición | Muestra |
|---|---|
| **The languages the service transcribes…** (`GET /v1/languages`) | Cada idioma con su modelo |
| **Work waiting and in progress, by job type** (`GET /v1/operations/queue`) | Trabajos por tipo y estado |
| **Metrics of the service** (`GET /v1/operations/metrics`) | Mensajes, cola y llamadas al motor en la última hora. Añada la cabecera `Accept: text/plain` para obtener el formato de Prometheus |

## Cuando una petición falla

| Respuesta | Causa | Qué hacer |
|---|---|---|
| `401 unauthorized` | La variable `key` está vacía o es incorrecta, o la petición no hereda la autorización | Revise la variable y la pestaña Authorization |
| `403 insufficient_scope` | A la clave le falta el ámbito; `detail` lo nombra | Use una clave con ese ámbito |
| `400 invalid_request` | El cuerpo o un parámetro no se ajusta al contrato; `detail` nombra el campo | Corríjalo. Un valor de ejemplo olvidado en un parámetro de consulta es una causa frecuente |
| `404 not_found` | La variable de ruta `uuid` no es una transcripción de esta clave | Revise el `uuid` |
| `422 media_host_not_allowed` | No está permitido leer la dirección del medio | Use HTTPS y un host de `MEDIA_ALLOWED_HOSTS` |
| Sin respuesta | `baseUrl` es incorrecta o el servicio no está en ejecución | Compruebe `baseUrl` con la petición de estado de salud |
