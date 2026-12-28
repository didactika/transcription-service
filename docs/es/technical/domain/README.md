---
id: DOM
status: draft
origin: code
sourceOfTruth: code
---

# Modelo de dominio

## Propósito

Convertir horas de habla grabada en texto es lento y frágil cuando se hace como un único trabajo largo por medio: un fallo pierde el medio entero, la máquina está o parada o sin memoria, y un medio con dos idiomas sale mal en uno de ellos. El servicio lee solo el audio de un medio situado en una dirección, encuentra el habla y el idioma de cada parte, transcribe muchas partes a la vez y devuelve segmentos, cada uno en su idioma. Cuando el modelo de voz se atasca escribiendo las mismas palabras en un tramo, el servicio deja fuera ese tramo e indica dónde está, en lugar de publicar ruido. Este modelo da nombre a los conceptos de ese trabajo.

## Jerarquía de entidades

La posición vertical de una entidad expresa su importancia para el objetivo del proyecto. No es herencia ni composición UML.

| Nivel | Significado | Entidades | Por qué están aquí |
| --- | --- | --- | --- |
| 1 | Núcleo: el proyecto no existe sin ellas | Solicitud | El servicio existe para recibir una solicitud del texto de un medio y llevarla hasta el final. |
| 2 | Estructurales: dependen directamente del núcleo | Medio, Ventana, Transcripción | Una solicitud lee un medio, se trabaja ventana a ventana y termina en una transcripción. |
| 3 | Detalle: matizan o especializan el nivel 2 | Región, Segmento, Tramo de revisión, Trabajo | El habla de un medio se encuentra en regiones; una transcripción está hecha de segmentos y nombra los tramos que dejó fuera; cada paso del trabajo es un trabajo de la cola. |
| 4 | Apoyo: catálogos, auditoría, configuración | Modelo, Credencial, Mensaje | Deciden quién puede pedir, qué modelo transcribe cada idioma y cómo se enteran otros servicios del trabajo. |

## Diagramas

![Modelo de dominio](./domain-model.svg)

![Modelo de dominio simplificado](./domain-model-simple.svg)

## Diccionario de entidades

| Entidad | Nivel | Definición | Atributos clave | Atributos omitidos y por qué |
| --- | --- | --- | --- | --- |
| Solicitud | 1 | Una petición del texto de un medio, por la API o por una orden. | `uuid`, `reference`, `priority`, `source`, `status`, `stage`, `waiting_for`, `history`, `languages`, `failure` | Los contadores de avance, los contadores de medios y los tiempos están en el [modelo de datos](../design/data-model/data-model.svg). Pasada su retención solo queda una lápida, para rechazar su `request.uuid`. |
| Medio | 2 | El archivo de audio o vídeo situado en una dirección HTTPS. Solo se lee su audio, en un canal a 16 kHz. Una orden puede llegar sin su dirección: se pide con `media_requested` cuando llega el turno de la solicitud y se da con `provide_media`. | `url`, `host`, `content_type`, `duration_seconds` | La dirección se olvida al cerrarse la solicitud; solo queda el host. |
| Ventana | 2 | Un tramo de unos `WINDOW_SECONDS` de un medio, cortado entre regiones, que se transcribe por separado. | `index`, `start_ms`, `end_ms`, `regions`, `status`, `words`, `review` | Se borra una vez montado el resultado, o cuando su solicitud termina de otro modo. |
| Transcripción | 2 | El resultado de una solicitud completada. | `segments`, `words`, `sha256`, `bytes`, `models`, `review`, `expires_at` | |
| Región | 3 | Un tramo de habla continua, con el idioma que se oye en él. | `start_ms`, `end_ms`, `language` | Vive dentro de su ventana, no en una tabla propia. |
| Segmento | 3 | Una línea del resultado: un inicio, un final, un texto y un idioma. | `start_ms`, `end_ms`, `text`, `language` | |
| Tramo de revisión | 3 | Un tramo del medio cuyas palabras el motor dejó fuera del resultado, para que alguien lo revise: el modelo de voz siguió escribiendo la misma palabra o frase en él, el tramo se volvió a decodificar y el bucle volvió a aparecer. | `start_ms`, `end_ms`, `reason` | No es una tabla: es una lista en la ventana y en la transcripción. `reason` tiene un único valor, `repetition`. |
| Trabajo | 3 | Una unidad de trabajo de la cola: entrada de órdenes, planificación, ventana, montaje, liberación o retención. | `type`, `status`, `attempts`, `available_at` | |
| Modelo | 4 | Un modelo de voz del catálogo del motor, con los idiomas que transcribe; uno de ellos identifica además el idioma de cada región. | nombre, idiomas, memoria | El catálogo es configuración del motor, no una tabla. |
| Credencial | 4 | Una clave de servicio o un token que identifica a un solicitante y lleva permisos. | identificador, permisos, caducidad | De una clave de servicio solo se guarda el hash, en un fichero. |
| Mensaje | 4 | Una orden recibida (`transcribe_media`, `provide_media`, `cancel_transcription`) o un evento publicado en el bus. | tipo, `uuid`, `fired_at` | Los guarda la librería de mensajería. |

## Reglas de negocio

| ID | Regla | Entidades | Origen |
| --- | --- | --- | --- |
| RN-001 | Un `request.uuid` repetido no crea trabajo nuevo, tampoco mientras se conserva la lápida de su solicitud tras su retención; uno usado por otro solicitante se rechaza. | Solicitud | `RequestsService.store`, `repeated`, `submitOrders` |
| RN-002 | Solo se leen direcciones HTTPS sin credenciales, de un host permitido y fuera de redes privadas; el motor vuelve a comprobar cada dirección resuelta, y que una redirección de un host permitido sigue en HTTPS y en direcciones públicas. | Medio | `MediaAddress.check`, `engine/speech_engine/media.py` |
| RN-003 | Los idiomas se detectan región a región; un único idioma esperado lo fija y varios acotan la elección. | Región | `engine/speech_engine/regions.py` |
| RN-004 | Ningún segmento mezcla dos idiomas; un idioma secundario sin modelo se deja fuera y se lista con `transcribed: false`; un medio en el que ninguno de sus idiomas tiene modelo se rechaza con `language_unsupported`. | Segmento, Modelo | `PlanRunner`, `SegmentBuilder` |
| RN-005 | Un medio sin habla se completa sin segmentos. | Solicitud, Transcripción | `PlanRunner`, `AssemblyRunner` |
| RN-006 | Un motor lleno, que no responde o que rechaza el token del servicio hace esperar al trabajo sin gastar un intento; un motor que perdió el medio lo vuelve a leer. | Trabajo | `EngineOutcomes`, `WindowRunner.prepareAgain` |
| RN-007 | Un solicitante solo ve sus propias solicitudes, salvo que tenga `transcriptions:read_all`; cualquier otra responde `404`. | Solicitud, Credencial | `RequestsService.visible` |
| RN-008 | Un resultado existe desde que se completa hasta `RESULT_RETENTION_HOURS` después. | Transcripción | `AssemblyRunner`, `RetentionRunner` |
| RN-009 | Una cancelación que llega antes que su solicitud deja la solicitud cancelada, con `transcription_canceled`, y la solicitud no crea trabajo al llegar; una de una solicitud que ya superó su retención no hace nada. | Solicitud, Mensaje | `RequestLedger.cancel` |
| RN-010 | Cada evento nombra su solicitud solo por `uuid` y `reference`; un resultado mayor que `EVENT_MAX_BYTES` viaja en partes ordenadas, cada una con la huella del total. | Mensaje, Transcripción | `TranscriptParts` |
| RN-011 | Un evento se publica si y solo si su cambio se guardó. | Mensaje | `EventOutbox` |
| RN-012 | Un trabajo que agota sus intentos hace fallar su solicitud y lanza `notification_generated`. | Trabajo, Solicitud | `ServiceWorker` |
| RN-013 | Con la comprobación de firmas activa, se rechaza una orden sin firma, alterada o ajena; si se exige cifrado, se rechaza `media.url` en claro. | Mensaje | `MessageGuard` |
| RN-014 | Una cancelación solo se aplica a una solicitud en la que todavía se está trabajando; una solicitud que terminó conserva su estado y su resultado, y no se publica nada. | Solicitud, Transcripción | `RequestLedger.cancel` |
| RN-015 | Una clave de servicio quitada de `AUTH_KEYS_FILE` deja de aceptarse sin reiniciar. | Credencial | `ServiceKeyStore` |
| RN-016 | Los modelos salen de la configuración: `ENGINE_MODEL`, `ENGINE_LANGUAGE_MODEL`, `ENGINE_LANGUAGE_ROUTES` y `MODELS_FILE`. Cuando no se nombra ningún modelo para identificar idiomas, Cohere Transcribe los identifica por sí mismo y cualquier otro modelo principal recibe `whisper-tiny`; nombrar para ello un modelo que no sabe identificar idiomas (un adaptador `onnx-asr` o `prompted`) detiene el motor al arrancar. `LANGUAGE_CANDIDATES` nombra los idiomas entre los que elegir cuando una solicitud no indica ninguno; uno que el motor no pueda identificar y transcribir también lo detiene. | Modelo | `engine/speech_engine/catalogue.py` (`select`, `Catalogue.candidates`) |
| RN-017 | Solo `RequestLedger` cambia el estado de una solicitud, y solo desde el estado que leyó, en una sentencia que además escribe el historial. | Solicitud | `RequestLedger.move` |
| RN-018 | Una solicitud termina `rejected` cuando solo su solicitante puede actuar (su dirección, su medio, sus idiomas) y `failed` cuando el servicio no pudo terminarla; `failure.side` indica cuál. | Solicitud | `FailureSides` |
| RN-019 | Como mucho se trabaja a la vez en `WORKER_PIPELINE_REQUESTS` solicitudes, y como mucho `WORKER_PREPARED_RESERVE` de ellas esperan su medio, se están preparando o esperan un hueco; una solicitud en cola espera su turno, entra una por cada plan tomado, y una solicitud cuyo medio ya se dio nunca queda retenida. | Solicitud, Trabajo | `ServiceWorker.planCondition` |
| RN-020 | Un bucle de repetición es una racha en la que la misma palabra, o el mismo grupo de hasta cuatro palabras, se repite al menos `ENGINE_LOOP_REPEATS` veces seguidas (10 por defecto); las palabras se comparan sin mayúsculas, acentos ni puntuación. `0` desactiva la búsqueda y `1` detiene el motor al arrancar. | Ventana, Tramo de revisión | `engine/speech_engine/loops.py` (`find_loops`), `config.py` (`_loop_repeats`) |
| RN-021 | Un trozo de habla con un bucle se vuelve a decodificar en dos partes, partido donde empieza el primer bucle (por la mitad cuando eso queda a menos de un segundo de un extremo del trozo). Cuando ninguna de las dos partes tiene bucle, sus palabras sustituyen a las del trozo; cuando el bucle vuelve, sus palabras se dejan fuera, se conservan las palabras de antes y de después y su tramo se informa con `reason: repetition`. | Ventana, Tramo de revisión | `SpeechEngine._without_loops`, `loops.py` (`split_point`, `without`) |
| RN-022 | Un tramo dejado fuera nunca hace fallar su solicitud: la solicitud se completa, y la transcripción, el resultado JSON y cada parte de `transcription_completed` listan todos los tramos en `review`, por orden de tiempo; `review` está vacío cuando no se dejó nada fuera, también con un motor que no lo informa. | Transcripción, Tramo de revisión | `RequestLedger.windowDone`, `AssemblyRunner`, `RequestViews.result` |
| RN-023 | Una opción nunca se ignora. Cada modelo del catálogo declara los estilos que escribe (`transcript_modes`: `verbatim`, y `clean` solo Cohere Transcribe 2.0) y el tramo más largo que admite (`clip_seconds`: 35 s Cohere Transcribe 2.0, 30 s los demás). Lo que un modelo de la solicitud no admite se rechaza con `option_unsupported`; solo el `422` de la API indica `allowed`. Las órdenes admiten las dos opciones. | Solicitud | `engine/speech_engine/library.py`, `engine/speech_engine/catalogue.py:348`, `src/modules/requests/options-check.ts:22` |
| RN-023 | El medio de una orden sin `media.url` se pide con `media_requested` solo cuando llega el turno de su solicitud; se vuelve a pedir pasado `MEDIA_REQUEST_TIMEOUT_MS`, hasta `MEDIA_REQUEST_ATTEMPTS` veces, y después la solicitud falla con `media_unreachable`. Cuando la dirección dada deja de abrir el medio (`media_access_denied`), una orden pide una nueva; una solicitud de la API falla. | Solicitud, Medio, Mensaje | `MediaRequests`, `RequestLedger.askForMedium`, `renewMedium` |
| RN-024 | De varios `provide_media` de una misma solicitud aplicados juntos, solo cuenta el más reciente por `fired_at`; una dirección rechazada solo rechaza una solicitud que espera su medio, y una orden para una solicitud que no lo espera no cambia nada. | Medio, Mensaje | `RequestsService.provideMedia`, `RequestLedger.giveMedia` |

## Ciclos de vida

Diagrama de estados de una solicitud. `completed`, `rejected`, `failed` y `canceled` son finales. `stage` y `waiting_for` dan más detalle dentro de un estado. Cada transición nombra el caso de uso que la provoca.

![Ciclo de vida de una solicitud](./entity-states/entity-states.svg)

![Estados de una solicitud en curso](./entity-states/entity-states-active.svg)

Diagrama de estados de un trabajo de la cola.

![Ciclo de vida de un trabajo](./entity-states/job-states.svg)

Diagrama de estados de una ventana de una solicitud.

![Ciclo de vida de una ventana](./entity-states/window-states.svg)
