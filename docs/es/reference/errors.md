---
title: Errores
summary: Todos los códigos de error de la API HTTP y todos los motivos por los que falla una transcripción, con su significado, si solicitar de nuevo puede funcionar y qué hacer.
order: 40
---

El servicio informa de los problemas de dos maneras. Una llamada a la API que no puede atenderse responde con un error HTTP. Una transcripción que se aceptó y después no puede completarse termina en el estado `failed` con un motivo. Esta página enumera ambos.

## La forma de un error HTTP

Todos los errores de la API son un cuerpo de tipo `application/problem+json`:

```json
{
  "type": "https://transcription.example.org/problems/media-host-not-allowed",
  "title": "Unprocessable request",
  "status": 422,
  "detail": "The host media.example.net is not in the list of allowed hosts.",
  "code": "media_host_not_allowed"
}
```

| Campo | Significado |
|---|---|
| `type` | Una dirección que nombra el tipo de problema: `PUBLIC_BASE_URL`, `/problems/` y el código con guiones |
| `title` | Un nombre breve del estado HTTP |
| `status` | El estado HTTP |
| `detail` | Una frase para una persona. Su redacción puede cambiar; no la compruebe desde un programa |
| `code` | Un código estable. Compruebe este |
| `allowed` | Solo con `option_unsupported`: qué puede enviarse en su lugar, `{transcript_mode: [...], region_max_seconds: {min, max}}` |

Un error nunca lleva una traza de pila ni datos internos.

## Códigos de error HTTP

| Estado | `code` | Significado | Repetir la solicitud | Qué hacer |
|---|---|---|---|---|
| 400 | `invalid_request` | El cuerpo, la ruta o un parámetro de consulta no se ajusta al contrato. También se rechaza un campo que no está en el contrato | No | Corrija la solicitud; `detail` nombra el campo |
| 401 | `unauthorized` | No hay credencial, o la que hay no es válida: clave desconocida, caducada o desactivada; token caducado o mal firmado | No | Envíe una clave de servicio o un token válidos |
| 403 | `insufficient_scope` | La credencial es válida pero le falta el ámbito de la operación | No | Use una credencial con el ámbito que nombra `detail` |
| 404 | `not_found` | La transcripción no existe o pertenece a otro solicitante; o la ruta no existe | No | Revise el `uuid` y la credencial |
| 405 | `method_not_allowed` | La ruta no acepta ese método HTTP | No | Use el método del contrato |
| 409 | `request_uuid_taken` | Otro solicitante ya usó este `request.uuid` | No | Elija otro uuid |
| 409 | `request_uuid_expired` | Este `request.uuid` perteneció a una transcripción que ya superó su retención | No | Solicite con un uuid nuevo |
| 409 | `result_not_ready` | La transcripción no se ha completado, así que no tiene resultado | Más tarde | Espere a que el estado sea `completed`. Una transcripción rechazada, fallida o cancelada nunca tiene resultado |
| 410 | `result_expired` | El resultado superó su retención y se eliminó | No | Solicite la transcripción de nuevo con un `request.uuid` nuevo |
| 413 | `payload_too_large` | El cuerpo es mayor que `BODY_LIMIT_BYTES` | No | Envíe un cuerpo más pequeño |
| 415 | `unsupported_media_type` | El cuerpo no se envía como `application/json` | No | Defina la cabecera `content-type` |
| 422 | `media_host_not_allowed` | No está permitido leer la dirección del medio: no es HTTPS, lleva credenciales, es una dirección privada o su host no está en `MEDIA_ALLOWED_HOSTS` | No | Use una dirección permitida |
| 422 | `option_unsupported` | El modelo del motor no admite las opciones: una transcripción `clean` en un modelo que solo escribe `verbatim`, o un `region_max_seconds` fuera del clip del modelo | No | Envíe uno de los valores de `allowed` |
| 429 | `rate_limited` | Demasiadas peticiones desde esta identidad, o demasiadas autenticaciones fallidas desde esta dirección, en un minuto | Más tarde | Reduzca el ritmo y vuelva a intentarlo |
| 500 | `internal_error` | El servicio falló de una forma que no tenía prevista | Más tarde | Vuelva a intentarlo; si persiste, los operadores deben leer el registro |
| 503 | `engine_unavailable` | El motor de voz no responde en este momento. Solo en `GET /v1/languages` y `GET /v1/operations/engine` | Más tarde | Vuelva a intentarlo; puede que el motor esté cargando sus modelos |

Un error HTTP para el que el servicio no tiene código propio lleva el código `http_error`.

`GET /health/ready` responde `503` con su propio cuerpo, `{"status": "unavailable", …}`, cuando la base de datos no responde.

## Motivos de fallo

Una transcripción rechazada o fallida lleva un objeto `failure`, en `GET /v1/transcriptions/{uuid}` y en el evento `transcription_failed`:

```json
{
  "reason_code": "media_access_denied",
  "message": "The address no longer gives access",
  "retryable": true,
  "attempts": 1,
  "side": "requester"
}
```

| Campo | Significado |
|---|---|
| `reason_code` | Un código estable, de la tabla siguiente |
| `message` | Una frase para una persona |
| `retryable` | Si solicitar de nuevo, con un `request.uuid` nuevo y, si hace falta, una dirección nueva, puede funcionar |
| `attempts` | Cuántas veces se intentó el trabajo que falló |
| `side` | Quién tiene que actuar: `requester` cuando el estado es `rejected`, `service` cuando es `failed` |

Los siete primeros códigos de la tabla son del lado del solicitante (la dirección, el medio, sus idiomas, sus opciones) y dejan la transcripción `rejected`; los cuatro últimos son del lado del servicio y la dejan `failed`. El servicio nunca reinicia una transcripción rechazada o fallida. «Solicitar de nuevo» significa siempre una solicitud nueva con un `request.uuid` nuevo.

| `reason_code` | Significado | Repetir la solicitud | Qué hacer |
|---|---|---|---|
| `media_host_not_allowed` | La dirección se rechazó cuando la solicitud llegó como orden, o cuando el motor la comprobó: no es HTTPS, lleva credenciales, es una dirección privada tras resolver el nombre, su host no está permitido o hay una redirección a una dirección que no es HTTPS, lleva credenciales o es privada | No | Use una dirección permitida. Compruebe que `MEDIA_ALLOWED_HOSTS` es igual en el plano de control y en el motor |
| `media_access_denied` | El host respondió `401`, `403` o `410`, antes o mientras el motor leía el medio: la dirección no da acceso, o ya no lo da, por ejemplo porque su firma o su permiso de lectura caducó o se revocó | Sí | Solicite de nuevo con una dirección renovada |
| `media_unreachable` | No hay nada en la dirección (`404`), o no se pudo llegar al host, este respondió un error pasajero (`502`, `503` con su `Retry-After`, `504`, `429`) o no respondió a tiempo tras varios intentos | Solo si la causa era pasajera | Revise la dirección y el host |
| `media_unsupported` | El archivo no tiene pista de audio, o ffmpeg no puede decodificarlo | No | Use otro archivo |
| `media_too_long` | El medio dura más que `MAX_MEDIA_SECONDS` del motor, 12 horas por defecto | No | Divida el medio |
| `language_unsupported` | El medio tiene habla y ninguno de los idiomas encontrados tiene modelo. Un idioma secundario sin modelo no hace fallar la solicitud: su habla queda fuera y figura con `transcribed: false` | No | Indique idiomas que el servicio transcribe, o añada un modelo para ese idioma |
| `option_unsupported` | El modelo del motor no admite las opciones de la solicitud: una transcripción `clean` en un modelo que solo escribe `verbatim`, o (por la API, cuando el motor no pudo comprobarlo antes) un `region_max_seconds` fuera de su clip. El motor la rechaza antes de leer el medio | No | Solicite de nuevo sin la opción, o con un valor que el modelo admita |
| `engine_unavailable` | El motor no respondió durante más de las seis horas que puede esperar un trabajo, o falló hasta que un trabajo agotó sus intentos | Sí | Solicite de nuevo más tarde. Los operadores recibieron `notification_generated` |
| `engine_rejected` | El motor rechazó por no válida la llamada del servicio: `400`, o `422` que no puede reintentarse con un código que no es ninguno de estos | No | Avise a los operadores: puede que el plano de control y el motor no coincidan |
| `event_too_large` | El resultado no puede dividirse en eventos de `EVENT_MAX_BYTES`. Falla una vez y no se reintenta | No | Pida a los operadores que aumenten `EVENT_MAX_BYTES` |
| `retries_exhausted` | Un trabajo falló `WORKER_MAX_ATTEMPTS` veces por otro motivo, o no pudo aplicarse la orden de la solicitud | Sí | Solicite de nuevo más tarde. Los operadores recibieron `notification_generated` |

## Lo que el propio servicio reintenta

Antes de que una solicitud falle, el propio servicio vuelve a intentar lo que puede ser pasajero:

| Situación | Qué hace el servicio |
|---|---|
| El motor está lleno (`429`) | Espera el tiempo que indica el motor, unos dos segundos, y vuelve a intentarlo. No se gasta ningún intento; solo un trabajo que sigue esperando tras seis horas hace fallar su solicitud |
| El motor no responde (sin conexión, `502`, `503`, `504`) | Espera sin gastar intentos mientras dure. Pasado `ENGINE_UNAVAILABLE_GRACE_MS` los operadores reciben `notification_generated` (`engine_unavailable`); tras seis horas de espera la solicitud falla con `engine_unavailable` |
| El motor rechaza el token del servicio (`401`, `403`) | Espera a un operador y vuelve a preguntar cada minuto, sin gastar intentos y sin hacer fallar la solicitud. Los operadores reciben `notification_generated` (`engine_unauthorized`) |
| El motor responde con otro error de servidor, o pasa más de `ENGINE_TIMEOUT_MS` sin enviar un byte o más de `ENGINE_CALL_DEADLINE_MS` en total | Vuelve a intentar el trabajo más tarde, cada vez tras una espera más larga, de 2 segundos hasta 15 minutos, gastando un intento |
| El host del medio no responde a tiempo | Vuelve a intentar el trabajo más tarde |
| El motor perdió el audio de un medio, por ejemplo tras un reinicio | Lee el medio de nuevo y después transcribe. No se gasta ningún intento |
| La dirección se rechaza, el acceso se deniega, el archivo no tiene audio, el medio es demasiado largo o ningún idioma tiene modelo | Rechaza la solicitud de inmediato: volver a intentarlo daría la misma respuesta |
| El motor rechaza la llamada por no válida (`400`, o `422` que no puede reintentarse) | Termina la solicitud de inmediato, con el código del motor o con `engine_rejected` |
| El resultado no cabe en eventos de `EVENT_MAX_BYTES` | Hace fallar la solicitud una sola vez con `event_too_large` |

## Códigos entre el plano de control y el motor

Estos códigos solo aparecen en los registros y en la tabla `operations.engine_call`. Un solicitante nunca los recibe.

| Código | Significado |
|---|---|
| `engine_full` | Todas las ranuras están ocupadas; se responde con `429` y `Retry-After` |
| `media_not_found` | El motor no tiene el audio de ese medio, o ya se liberó |
| `engine_error` | El motor falló de una forma que no tenía prevista |
| `loading` | El motor no ha terminado de cargar sus modelos |
| `unauthorized` | Falta el token de la llamada o no es correcto; se responde con `401` |
| `invalid_request` | La llamada no es válida; se responde con `400` |
| `option_unsupported` | Un modelo de la solicitud no admite sus opciones; se responde con `422` y `allowed`. La API lo convierte en su propio `422 option_unsupported`; un trabajo termina la solicitud con él |
| `client_gone` | Quien llamó colgó, así que el motor detuvo el trabajo: se detienen ffprobe y ffmpeg, se elimina el audio a medio escribir y se liberan los carriles. Se cuenta en `speech_engine_abandoned_total`, no como fallo |

## Órdenes que no pueden procesarse

Una orden no recibe respuesta HTTP. Esto es lo que ocurre con una orden incorrecta:

| Situación | Resultado |
|---|---|
| El cuerpo no sigue el contrato | Se confirma la recepción de la orden y se escribe en el registro del `subscriber`. No se publica ningún evento |
| No está permitido leer la dirección del medio | La solicitud se guarda como fallida y se publica `transcription_failed` con `media_host_not_allowed` y `attempts: 0` |
| El procesamiento falla por un motivo pasajero | La orden se vuelve a intentar tras `ORDER_RETRY_DELAY_MS`, hasta `ORDER_MAX_ATTEMPTS` veces, y después pasa a la cola `ORDER_DEAD_LETTER_QUEUE` (`<ORDER_QUEUE>.dead` por defecto) |
