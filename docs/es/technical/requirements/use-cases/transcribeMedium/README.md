---
id: UC-003
name: transcribeMedium
title: Transcribir un medio
actor: Requester, OrderingService
package: Transcription
status: draft
origin: code
sourceOfTruth: code
entryPoints: TRANSCRIPTION_PLAN, TRANSCRIPTION_WINDOW, TRANSCRIPTION_ASSEMBLY, MEDIA_RELEASE, main.worker
requirement: RF-002, RF-003, RF-013, RF-014
includes: 
extends: 
---

# UC-003 Transcribir un medio

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | **Requisitos** | [Análisis](../../../analysis/use-cases/transcribeMedium/README.md) | [Diseño](../../../design/use-cases/transcribeMedium/README.md) | [Implementación](../../../implementation/use-cases/transcribeMedium/README.md) | [Pruebas](../../../implementation/use-cases/transcribeMedium/README.md#pruebas) |

## Información del caso de uso

| Campo | Valor |
| --- | --- |
| Actor | Solicitante, Servicio que ordena |
| Actores secundarios | Media host, que sirve el audio al motor; Operator, que recibe `notification_generated` cuando el motor necesita ayuda o un trabajo falla definitivamente. |
| Paquete | Transcripción |
| Objetivo | Convertir el habla de una solicitud guardada en segmentos, cada uno en su idioma, dejando fuera lo que el modelo de voz solo pudo escribir como un bucle. |
| Tipo | Secundario, esencial |
| Nivel | Subfunción |
| Disparador | El `worker` toma el trabajo `TRANSCRIPTION_PLAN` de una solicitud en `queued` cuando le llega el turno. |
| Requisito | RF-002, RF-003, RF-013, RF-014 |
| Entidades del dominio | Solicitud, Medio, Región, Ventana, Segmento, Tramo de revisión, Transcripción, Modelo, Trabajo |

## Contexto

Una vez guardada la solicitud, el trabajo avanza solo en el `worker` y en el motor de voz. Se divide en trabajos para que un fallo repita una ventana y no el medio entero, y para que las ventanas de un medio se ejecuten en paralelo en cada hueco libre del motor. Un modelo de voz voraz cae a veces en un bucle y escribe la misma palabra cientos de veces a lo largo de un tramo; el motor encuentra esos bucles, vuelve a decodificar el tramo y deja fuera lo que sigue en bucle, indicando dónde, para que ningún ruido llegue al resultado.

## Interesados e intereses

| Interesado | Interés |
| --- | --- |
| Solicitante, Servicio que ordena | Un resultado cuyos segmentos nunca mezclan dos idiomas, sin ruido repetido, y una lista de los tramos dejados fuera para revisarlos; un desenlace, bueno o malo, con su motivo y su lado. |
| Persona que lee los subtítulos | Un texto que sigue el habla, nunca una palabra repetida cientos de veces. |
| Operador | El motor nunca se queda sin memoria; las caídas y un token rechazado hacen esperar el trabajo, no fallar, y lanzan una alerta; los fallos del servicio se distinguen de los del solicitante. |
| Servidor del medio | Su medio se lee una vez, solo su audio, y solo en una dirección que el servicio puede leer. |

## Precondiciones

- Una solicitud en `queued` con su trabajo `TRANSCRIPTION_PLAN`, que entra en la tubería cuando le llega el turno (`WORKER_PIPELINE_REQUESTS`, `WORKER_PREPARED_RESERVE`).
- El motor está listo, con su modelo principal y su modelo de idioma en memoria.

## Postcondiciones

- Éxito: La solicitud está `completed`; su resultado queda guardado con su huella y su `review`, los tramos dejados fuera, vacío cuando no hubo ninguno; se publica `transcription_completed` en una o varias partes; el motor libera su copia del audio.
- Fallo: La solicitud está `rejected` (su dirección, su medio o sus idiomas) o `failed` (el motor, intentos o esperas agotados, un resultado demasiado grande para los eventos) con un `reason_code` y `failure.side`; se publica `transcription_failed`, se descartan sus ventanas y sus trabajos en cola y se libera su medio.
- Garantía mínima: un tramo dejado fuera nunca hace fallar una solicitud, y un trabajo que llega después de que su solicitud terminara no cambia nada y se omite con su motivo.

## Flujo principal

| Paso | Actor | Sistema |
| --- | --- | --- |
| 1 |  | El `worker` toma el plan de una solicitud en cola con dirección mientras la reserva de preparados y la tubería tienen sitio, uno por cada toma, el primero en el orden de la cola. |
| 2 |  | Pasa la solicitud a `preparing`, esperando un carril del motor (`waiting_lane`); cuando la llamada tiene su carril, anota la llamada `started` y la etapa `reading`, y pide al motor que prepare el medio con las opciones de la solicitud (`transcript_mode`, `region_max_seconds`). |
| 3 | El servidor del medio sirve el medio. | El motor comprueba primero que los modelos de los idiomas esperados admiten las opciones; vuelve a comprobar la dirección, hace que ffmpeg lea solo su audio a su caché en un canal a 16 kHz y encuentra las regiones con habla, ninguna más larga que `region_max_seconds` o, sin él, `REGION_MAX_SECONDS`. |
| 4 |  | El motor identifica el idioma de cada región a partir de sus primeros `LANGUAGE_SAMPLE_SECONDS` con el modelo que identifica idiomas, y responde con el medio, sus regiones y sus idiomas con su proporción. |
| 5 |  | Conserva los idiomas que tienen modelo y corta sus regiones en ventanas de unos `WINDOW_SECONDS`, siempre entre regiones. |
| 6 |  | En una sola transacción pasa la solicitud a `prepared`, guarda las ventanas, encola un trabajo `TRANSCRIPTION_WINDOW` por ventana y publica `language_detected`. |
| 7 |  | Toma ventanas en cualquier worker, tantas a la vez como huecos tiene el motor, repartidas entre las solicitudes que tienen ventanas. |
| 8 |  | Cuando la llamada de una ventana tiene su hueco, marca la ventana como `RUNNING`; la primera pasa la solicitud a `transcribing` y publica `transcription_started`. |
| 9 |  | El motor agrupa las regiones de la ventana por idioma y manda cada grupo al modelo de su idioma, por lotes, en el `transcript_mode` de la solicitud. |
| 10 |  | El motor busca bucles de repetición en las palabras de cada trozo, no encuentra ninguno y responde con las palabras con sus tiempos, el modelo de cada idioma y un `review` vacío. |
| 11 |  | Guarda las palabras, los modelos y el `review` de la ventana; la última ventana en terminar pasa la solicitud a `assembling` y encola `TRANSCRIPTION_ASSEMBLY` en la misma transacción. |
| 12 |  | Une las palabras por orden de tiempo en segmentos de como mucho `SEGMENT_MAX_CHARS` y `SEGMENT_MAX_SECONDS` que nunca mezclan dos idiomas, reúne el `review` de cada ventana por orden de tiempo, calcula la huella y corta el resultado en eventos de `EVENT_MAX_BYTES`. |
| 13 |  | En una sola transacción marca la solicitud como `completed`, olvida su dirección, guarda la transcripción, borra las ventanas, encola `MEDIA_RELEASE` y publica `transcription_completed`; la liberación hace que el motor borre el audio. |

## Flujos alternativos

| ID | Empieza en el paso | Condición | Comportamiento | Termina |
| --- | --- | --- | --- | --- |
| A1 | 1 | La solicitud es una orden sin `media.url`. | La pasa a `awaiting_media` y publica `media_requested`; el plan espera hasta que `provide_media` la pasa a `preparing` ([Pedir una transcripción por el bus](../orderTranscription/README.md), A3 a A5). | Paso 2 |
| A2 | 4 | La solicitud espera un solo idioma. | Lo toma sin identificar; varios idiomas esperados acotan la elección. Una solicitud que no espera ninguno la deja a `LANGUAGE_CANDIDATES`. | Paso 5 |
| A3 | 5 | El medio no tiene habla. | No planifica ventanas; pasa la solicitud directamente a `assembling` y encola el montaje, que la completa sin segmentos y con un `review` vacío. | Paso 12 |
| A4 | 5 | Un idioma secundario no tiene modelo. | Deja sus regiones fuera de las ventanas y lista el idioma con `transcribed: false`. | Paso 6 |
| A5 | 2, 8 | El motor está lleno (`429`). | Devuelve la llamada y espera sin gastar un intento; la solicitud espera por `engine_busy`. | El mismo paso |
| A6 | 2, 8 | El motor no responde (sin respuesta, `502`, `503`, `504`). | Espera sin gastar un intento mientras dure (`engine_outage`); pasado `ENGINE_UNAVAILABLE_GRACE_MS` lanza `notification_generated` (`engine_unavailable`), como mucho una vez cada diez minutos por proceso. | El mismo paso |
| A7 | 2, 8 | El motor rechaza el token del servicio (`401`, `403`). | Espera a un operador (`operator`) sin gastar un intento y lanza `notification_generated` (`engine_unauthorized`). | El mismo paso |
| A8 | 9 | El motor perdió el medio (`404 media_not_found`), tras un reinicio. | Vuelve a leer el medio una sola vez para todas las ventanas de la solicitud (`reading_again`), guarda el nuevo medio y transcribe. | Paso 9 |
| A9 | 3, 9 | La dirección de una orden dejó de abrir el medio (`media_access_denied`) y quedan peticiones. | Descarta la dirección y publica `media_requested`: una solicitud que se está preparando vuelve a `awaiting_media`; una con ventanas las conserva y estas esperan al solicitante. | A1 |
| A10 | 10 | Un trozo tiene un bucle de repetición: la misma palabra, o el mismo grupo de hasta cuatro palabras, al menos `ENGINE_LOOP_REPEATS` veces seguidas. | Vuelve a decodificar el trozo en dos partes, partido donde empieza el bucle (por la mitad cuando eso queda a menos de un segundo de un extremo); ninguna de las dos partes tiene bucle, así que sus palabras sustituyen a las del trozo. Cuenta el bucle como encontrado y recuperado. | Paso 10 |
| A11 | A10 | El bucle vuelve a aparecer en las partes. | Deja fuera las palabras del bucle, conserva las palabras de antes y de después y informa de su tramo en `review` con `reason: repetition`. Cuenta el bucle como encontrado y cortado. La solicitud se completa igualmente. | Paso 11 |
| A12 | 10 | `ENGINE_LOOP_REPEATS` es `0`. | No busca bucles. | Paso 11 |
| A13 | 11 | El motor no informa `review`. | Guarda un `review` vacío para la ventana. | Paso 11 |
| A14 | 2, 8 | Una llamada falla por algo que puede pasar: el motor falló, no respondió dentro de `ENGINE_CALL_DEADLINE_MS`, o el medio no está accesible por ahora. | Lo vuelve a intentar con una espera al azar que se duplica (`retrying`), gastando un intento. | El mismo paso o E4 |
| A15 | Cualquiera | La solicitud terminó mientras tanto (cancelada, rechazada, fallida). | El trabajo no cambia nada y se omite con su motivo; un medio preparado para ella se libera. | Fin |

## Flujos de excepción

| ID | Empieza en el paso | Condición | Comportamiento | Termina |
| --- | --- | --- | --- | --- |
| E1 | 3 | El medio no se puede leer: una dirección que el motor no puede leer (`media_host_not_allowed`), sin acceso para una solicitud de la API o sin peticiones restantes (`media_access_denied`), no es un medio o no tiene audio (`media_unsupported`), dura más de `MAX_MEDIA_SECONDS` (`media_too_long`). | Rechaza la solicitud con el código del motor (`side: requester`) y publica `transcription_failed`. | Fin |
| E2 | 5 | Ninguno de los idiomas del habla tiene modelo. | Rechaza la solicitud con `language_unsupported` y libera el medio. | Fin |
| E3 | 2, 8 | El motor rechaza la llamada por no válida (`400`, o `422` que no puede reintentarse). | Termina la solicitud de inmediato: `rejected` con el código del motor cuando es un código de fallo, si no `failed` con `engine_rejected`. | Fin |
| E4 | A14 | El trabajo agota `WORKER_MAX_ATTEMPTS`. | Hace fallar el trabajo y termina la solicitud con el código que guardó el trabajo (`engine_unavailable`, `media_unreachable`), si no con `retries_exhausted`, y lanza `notification_generated` (`transcription_job_failed`). | Fin |
| E5 | A5, A6, A7 | Un trabajo sigue esperando más de seis horas. | Hace fallar el trabajo y la solicitud con `engine_unavailable` y lanza `notification_generated`. | Fin |
| E6 | 12 | El resultado no se puede cortar en eventos de `EVENT_MAX_BYTES`. | Hace fallar la solicitud una sola vez con `event_too_large` (`side: service`). | Fin |
| E7 | 3, 9 | Un modelo de la solicitud no admite sus opciones (`422 option_unsupported`): una orden con `clean` para un modelo que solo escribe `verbatim`, o una solicitud de la API que el motor no pudo comprobar antes. | Rechaza la solicitud con `option_unsupported` (`side: requester`) antes de leer el medio y publica `transcription_failed`, sin `allowed`. Nunca la transcribe con otras opciones. | Fin |

## Reglas de negocio

| ID | Regla |
| --- | --- |
| RN-003 | Los idiomas se detectan región a región. Un único idioma esperado lo fija; varios acotan la elección. |
| RN-004 | Ningún segmento mezcla dos idiomas. Un idioma secundario sin modelo se deja fuera y se lista con `transcribed: false`; solo se rechaza, con `language_unsupported`, un medio en el que ninguno de sus idiomas tiene modelo. |
| RN-005 | Un medio sin habla se completa sin segmentos. |
| RN-006 | Un motor lleno, que no responde o que rechaza el token hace esperar al trabajo sin gastar un intento. Un motor que perdió el medio lo vuelve a leer. |
| RN-012 | Un trabajo que agota sus intentos hace fallar su solicitud y lanza `notification_generated`. |
| RN-016 | Los modelos salen de la configuración; Cohere Transcribe identifica los idiomas por sí mismo, y cualquier otro modelo principal recibe `whisper-tiny` salvo que `ENGINE_LANGUAGE_MODEL` nombre uno. |
| RN-018 | `rejected` cuando solo el solicitante puede actuar, `failed` cuando el servicio no pudo terminar; `failure.side` indica cuál. |
| RN-019 | Como mucho se trabaja a la vez en `WORKER_PIPELINE_REQUESTS` solicitudes; entra una solicitud en cola por cada plan tomado. |
| RN-020 | Un bucle de repetición es una racha de la misma palabra, o del mismo grupo de hasta cuatro palabras, al menos `ENGINE_LOOP_REPEATS` veces; `0` desactiva la búsqueda. |
| RN-023 | Una opción nunca se ignora: lo que un modelo de la solicitud no admite se rechaza con `option_unsupported`, y un trozo con un bucle se vuelve a decodificar en el mismo `transcript_mode`. |
| RN-021 | Un trozo con un bucle se vuelve a decodificar en dos partes; lo que vuelve a repetirse se deja fuera y se informa con `reason: repetition`. |
| RN-022 | Un tramo dejado fuera nunca hace fallar la solicitud; la transcripción y `transcription_completed` lo listan en `review`. |
| RN-023 | El medio de una orden se pide solo cuando llega su turno; una dirección que deja de abrir el medio hace pedir una nueva. |

## Requisitos especiales

| ID | Cómo condiciona este caso de uso |
| --- | --- |
| RNF-001 | Las ventanas de un medio se ejecutan en paralelo en cada hueco libre; el plano de control nunca es el cuello de botella. |
| RNF-002 | Un fallo repite como mucho las ventanas que estaban en curso; cada cambio de estado es condicional, así que ningún trabajo se hace dos veces. |
| RNF-003 | El motor admite trabajo por huecos dentro de `ENGINE_MEMORY_SHARE` y responde `429` cuando está lleno. |
| RNF-004 | El motor vuelve a comprobar la dirección, cada dirección a la que resuelve el nombre y cada redirección. |
| RNF-007 | La dirección se olvida cuando la solicitud se completa, falla o se cancela. |
| RNF-010 | Un bucle del modelo nunca llega al resultado como texto; se conservan las repeticiones reales por debajo de `ENGINE_LOOP_REPEATS`. |

## Puntos de extensión

| Punto | Caso de uso |
| --- | --- |
| Paso 1, A1 y A9 | El medio lo da el servicio que ordena en [Pedir una transcripción por el bus](../orderTranscription/README.md) (UC-002, A4). |
| Cualquier paso mientras se trabaja en la solicitud | [Cancelar una transcripción](../cancelTranscription/README.md) (UC-006). |

## Escenarios

| ID | Camino | Resultado esperado | Cubierto por |
| --- | --- | --- | --- |
| S1 | Flujo principal | Transcrito ventana a ventana; resultado y `transcription_completed` con su huella | `tests/integration/transcriptions.spec.ts:62` |
| S2 | Flujo principal, estados | `stage` y `waiting_for` en cada paso | `tests/integration/request-lifecycle.spec.ts:59` |
| S3 | Pasos 4, 5 y 12 | Cada región en su idioma; segmentos de un solo idioma cada uno | `engine/tests/test_server.py:65`, `tests/integration/transcriptions.spec.ts:119`, `tests/unit/domain.spec.ts:45` |
| S4 | Paso 5 | Ventanas cortadas entre regiones, de aproximadamente la duración objetivo | `tests/unit/domain.spec.ts:12` |
| S5 | Paso 10 | Un trozo sin bucles se decodifica una sola vez | `engine/tests/test_loops.py:122` |
| S6 | A1 | El medio se pide solo cuando llega el turno y se transcribe una vez dado | `tests/integration/transcriptions.spec.ts:271` |
| S7 | A2 | Un único idioma esperado se toma sin identificar | `engine/tests/test_server.py:76` |
| S8 | A3 | Sin habla: completada sin segmentos | `tests/integration/transcriptions.spec.ts:200`, `tests/unit/domain.spec.ts:28` |
| S9 | A4 y E2 | Un idioma secundario se deja fuera; un medio sin ningún idioma admitido se rechaza | `tests/integration/transcriptions.spec.ts:140`, `tests/unit/domain.spec.ts:21` |
| S10 | A5 y A8 | Espera mientras el motor está lleno; vuelve a preparar el medio cuando el motor lo perdió | `tests/integration/transcriptions.spec.ts:228`, `engine/tests/test_server.py:135` |
| S11 | A8 | Un medio perdido se vuelve a leer una sola vez para todas las ventanas | `tests/integration/transcriptions.spec.ts:458` |
| S12 | A6 | Espera a un motor que no está, sin intentos ni llamadas fallidas; alerta pasado el margen | `tests/unit/engine-outage.spec.ts:75`, `tests/integration/transcriptions.spec.ts:504`, `tests/unit/requests.spec.ts:136` |
| S13 | A7 | Espera a un operador mientras se rechaza el token | `tests/integration/request-lifecycle.spec.ts:124` |
| S14 | A9 | Se pide una nueva dirección cuando el motor perdió el medio de una ventana y la dirección caducó | `tests/integration/transcriptions.spec.ts:480` |
| S15 | A10 | Se recupera un bucle que no vuelve a aparecer una vez partido el trozo | `engine/tests/test_loops.py:103` |
| S16 | A11 | Un bucle que vuelve a aparecer se deja fuera y su tramo se da para revisar; guardado, en el resultado y en el evento | `engine/tests/test_loops.py:113`, `tests/integration/transcriptions.spec.ts:159` |
| S17 | A10, A12 y RN-020 | Qué es un bucle: veinte repeticiones lo son, ocho no; grupos, mayúsculas, acentos; `0` no encuentra ninguno; el umbral se lee del entorno | `engine/tests/test_loops.py:24`, `engine/tests/test_loops.py:30`, `engine/tests/test_loops.py:35`, `engine/tests/test_loops.py:42`, `engine/tests/test_loops.py:49`, `engine/tests/test_loops.py:134` |
| S18 | A13 | `review` vacío de un motor que no lo informa | `tests/integration/transcriptions.spec.ts:185` |
| S19 | A10 y A11, contadores | Bucles encontrados, recuperados y cortados en `/metrics` | `engine/tests/test_server.py:266` |
| S20 | A14 y E1 | Falla de inmediato cuando la dirección ya no da acceso; reintenta cuando el medio no está accesible por ahora | `tests/integration/transcriptions.spec.ts:215` |
| S21 | A14 | Abandona una llamada pasado su plazo y mantiene su fila en reintento | `tests/unit/engine-outage.spec.ts:101` |
| S22 | E3 | `engine_rejected` para una llamada que el motor rechaza por no válida | `tests/unit/requests.spec.ts:125` |
| S23 | E4 | Solicitud fallida y `notification_generated` cuando un trabajo termina en `FAILED` | `tests/integration/worker.spec.ts:61` |
| S24 | E5 | Un proceso que espera más allá del techo falla | `tests/unit/worker-limits.spec.ts:74` |
| S25 | E6 | `event_too_large` una sola vez, como fallo del servicio | `tests/integration/request-lifecycle.spec.ts:137` |
| S26 | Paso 1 y RN-019 | Las solicitudes en cola entran una por cada toma mientras la reserva y la tubería tienen sitio | `tests/integration/transcriptions.spec.ts:297` |
| S27 | Pasos 2, 3 y 9 | Las opciones llegan a la preparación, a cada ventana y a la nueva lectura de un medio perdido; sin ellas, las llamadas son las de antes | `tests/integration/transcript-options.spec.ts:61`, `tests/integration/transcript-options.spec.ts:80`, `tests/integration/transcript-options.spec.ts:47` |
| S28 | Pasos 3 y 9 en el motor | Regiones no más largas que las pedidas; `clean` pedido al procesador de Cohere y al modelo también al decodificar de nuevo | `engine/tests/test_server.py:296`, `engine/tests/test_server.py:285`, `engine/tests/test_models.py:255` |
| S29 | A10 y A11 con `clean` | Un bucle se decodifica de nuevo en el mismo estilo; uno que vuelve se deja fuera para revisión | `engine/tests/test_loops.py:145`, `engine/tests/test_loops.py:153` |
| S30 | E7 | Un modelo sin `clean` lo rechaza en la comprobación, en la preparación y en una ventana; ningún otro modelo escribe `verbatim` en su lugar | `engine/tests/test_server.py:308`, `engine/tests/test_models.py:302`, `engine/tests/test_catalogue.py:200`, `tests/unit/requests.spec.ts:185` |
| S27 | Paso 7 | Huecos repartidos entre las solicitudes | `tests/integration/window-scheduling.spec.ts:93` |
| S31 | Paso 4, A2 | Una solicitud sin idiomas elige entre los de `LANGUAGE_CANDIDATES`; uno solo se toma sin identificar; uno que el motor no sabe identificar lo detiene al arrancar | `engine/tests/test_server.py:85`, `engine/tests/test_server.py:95`, `engine/tests/test_catalogue.py:55`, `engine/tests/test_catalogue.py:63` |
| S28 | A15 | Se libera un medio preparado para una solicitud cancelada mientras tanto | `tests/integration/request-lifecycle.spec.ts:91` |

## Especificación

Fuente de verdad del comportamiento: [specification.puml](./specification.puml)

### La solicitud

![La solicitud](./specification.svg)

### Las ventanas

![Las ventanas](./specification-windows.svg)
