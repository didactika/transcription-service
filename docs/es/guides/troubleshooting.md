---
title: Resolución de problemas
summary: Síntomas, sus causas y qué hacer, para el arranque del servicio, las solicitudes, las esperas, las solicitudes fallidas, los resultados, los eventos y la capacidad.
order: 110
---

Busque el síntoma en las tablas y lea después la breve explicación que sigue a la tabla, cuando la hay. Todos los códigos figuran también en [Errores](page:reference/errors).

## El servicio no arranca

| Síntoma | Causa | Qué hacer |
|---|---|---|
| Un proceso se detiene de inmediato e imprime una lista de problemas | Falta una variable o tiene un valor no permitido. Cada proceso comprueba solo las variables que usa | Corrija las variables enumeradas. Véase [Variables de entorno](page:reference/environment-variables) |
| La API se detiene y pide un método de autenticación | No está definida ni `AUTH_KEYS_FILE` ni `AUTH_JWT_ISSUER` | Defina al menos una. Véase [Autenticación](page:guides/authentication) |
| La API se detiene y pide `AUTH_JWT_AUDIENCE` o las claves del emisor | `AUTH_JWT_ISSUER` está definida sin `AUTH_JWT_AUDIENCE`, o sin `AUTH_JWT_JWKS_URL` ni `AUTH_JWT_PUBLIC_KEY_FILE` | Defínalas |
| Un proceso se detiene e indica que el token del motor es demasiado corto | `ENGINE_TOKEN` o el contenido de `ENGINE_TOKEN_FILE` tiene menos de 32 caracteres | Cree un token más largo, el mismo para el plano de control y para el motor |
| `docker compose up` se detiene con «set POSTGRES_PASSWORD» | El archivo de Compose exige esa variable | Indíquela en el shell o en un archivo `.env` |
| El motor se detiene y enumera los nombres de los modelos | `ENGINE_MODEL`, `ENGINE_LANGUAGE_MODEL` o una ruta nombra un modelo que no está en el catálogo | Use uno de los nombres enumerados |
| El motor se detiene e indica que un modelo no puede identificar idiomas | `ENGINE_LANGUAGE_MODEL` nombra un modelo Parakeet, Canary o Rumble | Nombre un modelo Whisper o Cohere Transcribe, o déjela vacía |
| El motor se detiene e indica que `LANGUAGE_CANDIDATES` nombra un idioma que no puede identificar y transcribir | La lista contiene un código que el modelo de idiomas no conoce, o que ningún modelo transcribe | Use los códigos que enumera el mensaje, o deje la variable vacía |
| El motor se para y dice que `ENGINE_LOOP_REPEATS` debe ser 0 o al menos 2 | `ENGINE_LOOP_REPEATS=1`, que tomaría cada palabra por un bucle | Ponga `0` para desactivar la búsqueda, o 2 o más; 10 por defecto |
| El motor tarda minutos en quedar listo tras el primer arranque | Está descargando los pesos de sus modelos | Espere y lea su registro. La primera vez necesita acceso de salida a Hugging Face |
| `/health/ready` responde `503` | La API no puede llegar a la base de datos | Revise `DATABASE_URL` y la base de datos |
| Un proceso se detiene e indica `EVENT_SIGNATURE_CHECK needs EVENT_TRUSTED_KEYS_FILE` o `EVENT_ENCRYPTION_CHECK needs EVENT_ENCRYPTION_KEY_FILE` | Se activó una comprobación de los mensajes sin las claves que necesita | Defina el archivo, o vuelva a poner la comprobación en `off` |
| Un proceso se detiene e indica que un archivo de claves `could not be read` | El archivo que indica una de las variables `EVENT_*_FILE` no existe, no es JSON válido o contiene una clave de otro tipo, como una clave X25519 en `EVENT_SIGNING_KEY_FILE` | Revise la ruta y el contenido. El mensaje nombra la variable y el archivo |

## Se rechazan las llamadas a la API

| Síntoma | Causa | Qué hacer |
|---|---|---|
| `401 unauthorized` | Falta la cabecera `Authorization: Bearer`; la clave es desconocida, ha caducado o está desactivada; el token ha caducado, está mal firmado o es de otro emisor o audiencia | Revise la credencial |
| `401` justo después de añadir una clave al archivo | El archivo se vuelve a leer como mucho cada `AUTH_KEYS_RELOAD_SECONDS` (30 segundos) | Espere y vuelva a intentarlo. Si persiste, revise el registro: un archivo que no es JSON válido se ignora y se mantienen las claves anteriores |
| `403 insufficient_scope` | La credencial es válida pero le falta el ámbito que nombra `detail` | Añada el ámbito |
| `404 not_found` para una transcripción que existe | Pertenece a otra identidad | Use la credencial que la solicitó, o una con `transcriptions:read_all` |
| `409 request_uuid_taken` | Otra identidad ya usó ese `request.uuid` | Elija otro uuid |
| `409 request_uuid_expired` | Ese `request.uuid` perteneció a una transcripción que ya superó su retención | Solicite con un uuid nuevo |
| `400 invalid_request` | El cuerpo o un parámetro no se ajusta al contrato; `detail` nombra el campo. Los campos que no están en el contrato se rechazan | Corrija la solicitud |
| `422 media_host_not_allowed` | La dirección no es HTTPS, lleva usuario o contraseña, es una dirección privada o su host no está en `MEDIA_ALLOWED_HOSTS` | Use una dirección permitida, o añada el host a `MEDIA_ALLOWED_HOSTS` en el plano de control y en el motor |
| `429 rate_limited` | Más de `RATE_LIMIT_PER_MINUTE` peticiones en un minuto desde esta identidad | Reduzca el ritmo, o aumente el límite |
| `503 engine_unavailable` en `/v1/languages` o `/v1/operations/engine` | La API no puede llegar al motor, o el motor todavía está cargando | Revise el motor y `ENGINE_URL` |

## Una transcripción no avanza

| Síntoma | Causa | Qué hacer |
|---|---|---|
| Se queda en `queued` con `waiting_for: pipeline` | Ya se está trabajando en `WORKER_PIPELINE_REQUESTS` solicitudes, o no hay ningún worker en ejecución | Es normal durante un pico. Si no, revise los workers y `GET /v1/operations/queue` |
| Se queda en `awaiting_media` | El solicitante no ha respondido a `media_requested` con `provide_media` | Revise el servicio que ordena. Tras `MEDIA_REQUEST_ATTEMPTS` preguntas la solicitud se rechaza con `media_unreachable` |
| Se queda en `preparing` con `waiting_for: engine_lane` | Los carriles de descarga y análisis del motor están ocupados con otros medios | Nada; continúa cuando se libera un carril |
| Se queda mucho tiempo en `preparing` con `stage: reading` | El motor está leyendo un medio largo, o el host del medio es lento. La descarga se corta en `MEDIA_TIMEOUT_PER_SECOND` × duración + `MEDIA_TIMEOUT_MARGIN_SECONDS`, y nunca más tarde que `MEDIA_TIMEOUT_SECONDS` (una hora) | Espere y lea el registro del motor |
| Se queda en `prepared` o `transcribing` con `waiting_for: window_slot` o `engine_busy`, y `windows.done` crece despacio | El motor tiene menos ranuras de las que necesita el trabajo | Véase [Despliegue y dimensionamiento](page:guides/deployment-and-sizing) |
| `waiting_for: engine_outage` | El motor no responde | Revise el motor. Los trabajos esperan sin gastar intentos; `notification_generated` (`engine_unavailable`) avisa pasado `ENGINE_UNAVAILABLE_GRACE_MS`, y tras seis horas de espera la solicitud falla con `engine_unavailable` |
| `waiting_for: operator` | El motor rechaza el token del servicio (`401` o `403`) | Haga que `ENGINE_TOKEN` o `ENGINE_TOKEN_FILE` coincidan en el plano de control y en el motor. Los trabajos vuelven a preguntar cada minuto y continúan solos |
| Se queda en `transcribing`, `windows.done` no crece y `waiting_for` es `null` | Un worker murió con las ventanas reservadas | Los trabajos de un worker muerto se toman de nuevo a los cinco minutos |
| Todo se detuvo unos cinco minutos tras un reinicio y después continuó | Los trabajos reservados por el proceso que murió esperaron a que caducara su reserva | Nada; es la recuperación prevista |
| El contador `speech_engine_refused_full_total` del motor crece deprisa | Varios workers comparten el motor, o el motor tiene menos ranuras que cuando el worker las leyó | No se rompe nada: los trabajos esperan sin gastar intentos. Dé al motor más núcleos y memoria para avanzar más |

### Por qué un motor ocupado no es un fallo

Cuando todas las ranuras están ocupadas, el motor responde `429` y el worker devuelve el trabajo a la cola durante unos dos segundos. Esto no cuenta como intento, así que una solicitud no falla porque el motor estuviera ocupado, salvo que siga esperando más de las seis horas que el worker permite a cualquier espera. Solo tarda más.

## Una transcripción ha fallado

`failure.reason_code` de la solicitud, o del evento `transcription_failed`, indica la causa, y `failure.side` indica quién tiene que actuar: `requester` cuando el estado es `rejected` (los seis primeros códigos de la tabla), `service` cuando es `failed` (los cuatro últimos).

| `reason_code` | Causa | Qué hacer |
|---|---|---|
| `media_host_not_allowed` | Se rechazó la dirección: no es HTTPS, lleva credenciales, es una dirección privada o su host no está permitido. También cuando una redirección lleva a una dirección que no es HTTPS, lleva credenciales o es privada | Use una dirección permitida |
| `media_access_denied` | El host respondió que el acceso no está permitido o que ya no lo está (`401`, `403` o `410`), normalmente por una firma caducada. También responde así un almacén que solo sirve a ciertos orígenes: el motor envía como `Referer` el origen de la dirección que recibió, y el almacén debe permitirlo | Solicite de nuevo con una dirección renovada y un `request.uuid` nuevo |
| `media_unreachable` | No hay nada en la dirección (`404`), o el host no respondió, o respondió que no estaba disponible por un tiempo (`502`, `503`, `504`), tras varios intentos | Revise la dirección y el host |
| `media_unsupported` | El archivo no tiene pista de audio, o ffmpeg no puede decodificarlo | Use otro archivo |
| `media_too_long` | El medio dura más que `MAX_MEDIA_SECONDS` (12 horas) | Divida el medio, o aumente el límite en el motor |
| `language_unsupported` | El medio tiene habla, pero ninguno de los idiomas encontrados tiene modelo. Normalmente la solicitud indicó idiomas para los que el motor no tiene modelo | Indique idiomas que el motor transcribe (`GET /v1/languages`), o añada un modelo o una ruta: [Elegir un modelo](page:guides/choose-a-model) |
| `engine_unavailable` | El motor no respondió durante más de las seis horas que puede esperar un trabajo, o falló y el trabajo agotó sus intentos | Revise el motor y después solicite de nuevo con un `request.uuid` nuevo |
| `engine_rejected` | El motor rechazó por no válida la llamada del servicio (`400`, o `422` que no puede reintentarse con un código propio) | Lea el registro del worker y del motor; el plano de control y el motor pueden ser de versiones distintas |
| `event_too_large` | El resultado no puede dividirse en eventos de `EVENT_MAX_BYTES`; no se reintenta | Aumente `EVENT_MAX_BYTES` y solicite de nuevo con un `request.uuid` nuevo |
| `retries_exhausted` | Un trabajo falló `WORKER_MAX_ATTEMPTS` veces por otro motivo, o no pudo aplicarse la orden de la solicitud | Lea el evento `notification_generated` y el registro del worker |

Una solicitud rechazada o fallida nunca se reinicia. Solicite de nuevo con un `request.uuid` nuevo.

### Una dirección aceptada y después rechazada

La dirección se comprueba dos veces: el plano de control lo hace cuando llega la solicitud y el motor cuando lee el audio. `MEDIA_ALLOWED_HOSTS` debe ser igual en ambos. Si el plano de control acepta un host que el motor no tiene en su lista, la solicitud se acepta con `201` y después se rechaza con `media_host_not_allowed`.

## El resultado no es el esperado

| Síntoma | Causa | Qué hacer |
|---|---|---|
| `409 result_not_ready` | La transcripción no está en `completed`: todavía se está trabajando en ella, o se rechazó, falló o se canceló | Lea el estado de la transcripción |
| `410 result_expired` | Pasó más de `RESULT_RETENTION_HOURS` desde que se completó | Solicite la transcripción de nuevo |
| El resultado no tiene segmentos y `language` es `null` | El motor no encontró habla en el medio | Compruebe que el medio tiene una voz audible |
| Falta parte del habla y un idioma aparece con `transcribed: false` | Ese idioma no tiene modelo, así que sus regiones quedaron fuera | Añada un modelo o una ruta para él |
| Falta un tramo del habla y `transcript.review` lo indica con `reason: repetition` | El modelo de voz cayó ahí en un bucle de repetición y escribió una y otra vez la misma palabra o frase. El motor decodificó el tramo de nuevo en dos partes, volvió a repetirse, así que dejó fuera esas palabras y conservó las de antes y después. La transcripción sigue en `completed` | Escuche el tramo entre `start_ms` y `end_ms` y escriba su texto a mano si importa. `speech_engine_loops_cut_total` cuenta estos tramos y `ENGINE_LOOP_REPEATS` fija cuántas repeticiones forman un bucle. Para intentarlo de nuevo, solicite la transcripción con `transcript_mode: clean` y, si hace falta, otro `region_max_seconds` |
| `422 option_unsupported`, o una transcripción `rejected` con ese código | El modelo del motor no admite `transcript_mode` o `region_max_seconds`: solo Cohere Transcribe 2.0 escribe `clean`, y cada modelo admite tramos hasta su propio clip | Envíe uno de los valores de `allowed`, o no indique la opción |
| El texto está en un idioma equivocado | La detección eligió un idioma cercano, o la solicitud indicó un idioma que no está en el medio | Indique los idiomas correctos en `options.languages` |
| Algunas frases están escritas en un idioma que nadie habla en el medio, incluso en otro alfabeto | El modelo podía elegir cualquier idioma y tomó un ruido o una frase mal pronunciada por ese idioma | Defina `LANGUAGE_CANDIDATES` en el motor con los idiomas de sus medios, o indíquelos en `options.languages` |
| Frases cortas en otro idioma aparecen en el idioma principal | Las regiones más cortas que `LANGUAGE_MIN_SPAN_SECONDS` (4 segundos) toman el idioma que las rodea | Reduzca esa variable en el motor; `0` desactiva el suavizado |
| `words` es una lista vacía | La solicitud no pidió `word_timestamps` | Solicite de nuevo con `options.word_timestamps: true` |
| Los tiempos de los subtítulos son aproximados | El modelo es `rumble-2-flash`, que no marca los tiempos de sus palabras | Use un modelo que marque los tiempos de las palabras |
| Los segmentos son demasiado largos o demasiado cortos para su reproductor | Los valores predeterminados son 84 caracteres y 6 segundos | Defina `options.segmentation` en la solicitud, o `SEGMENT_MAX_CHARS` y `SEGMENT_MAX_SECONDS` en el servicio |

## Eventos y órdenes

| Síntoma | Causa | Qué hacer |
|---|---|---|
| No llega ningún evento | `EVENTS_ENABLED` es `false`, el `publisher` no está en ejecución o su cola no está vinculada a la clave de enrutamiento correcta | Revise las tres cosas. Las claves de enrutamiento son `<EVENT_NAMESPACE>.<name>` |
| Los eventos llegan tarde y todos juntos | El `publisher` estuvo caído; los eventos esperaron en la bandeja de salida | No se perdió nada. Averigüe por qué se detuvo el `publisher` |
| Una orden no tiene efecto | El `subscriber` no está en ejecución, la propiedad AMQP `type` no es la clave de enrutamiento, o el cuerpo no es válido y solo se registró | Revise el registro del `subscriber` |
| `cancel_transcription` no tiene efecto | La solicitud ya había terminado: se queda como terminó, con su resultado, y ningún evento responde | Nada; para descartar un resultado, basta con no usarlo |
| Las órdenes se acumulan en `ORDER_DEAD_LETTER_QUEUE` (`<ORDER_QUEUE>.dead` por defecto) | Fallaron `ORDER_MAX_ATTEMPTS` veces | Busque la causa en el registro del `subscriber`, corríjala y vuelva a publicar las órdenes |
| `transcription_completed` llega varias veces para una misma solicitud | El resultado no cabía en un evento y llegó en partes; o el bus entregó un mensaje dos veces | Una las partes por `part.index`; ignore un mensaje cuyo `uuid` ya haya procesado |
| La huella no coincide | Los segmentos no se unieron en el orden de `part.index`, falta una parte o el JSON no se escribió en la forma canónica | Véase [Leer el resultado](page:guides/read-the-result#comprobar-la-huella) |
| Los eventos parecen desordenados | No se acuerda ningún orden entre mensajes | Compare `fired_at` |
| El `publisher` o el `subscriber` no logra conectarse y registra un error de certificado | `RABBITMQ_URL` usa `amqps://` y el certificado del broker procede de una autoridad de certificación en la que el proceso no confía, o nombra otro host | Asigne a `NODE_EXTRA_CA_CERTS` el archivo PEM de esa autoridad y use en `RABBITMQ_URL` el nombre de host que figura en el certificado |

## Mensajes rechazados

Una orden que no supera las comprobaciones de su firma o de sus campos sellados se confirma y nunca se reintenta, de modo que no llega a `ORDER_DEAD_LETTER_QUEUE` y ningún evento la responde: el solicitante de un `transcribe_media` rechazado no recibe nada. El único rastro es una advertencia en el registro del `subscriber`, `Rejected the message <type> <id>: <reason>`. Busque el motivo en la tabla.

| Motivo en el registro | Causa | Qué revisar |
|---|---|---|
| `it is not signed` | `EVENT_SIGNATURE_CHECK` es `require` y la orden llegó sin `x-signature-key` ni `x-signature` | Que el solicitante tenga definida `EVENT_SIGNING_KEY_FILE` y se haya reiniciado. Use `verify` hasta que todos los solicitantes firmen |
| `it is signed by an unknown key (<fingerprint>)` | La huella no está entre las claves de `EVENT_TRUSTED_KEYS_FILE` | Que la clave pública del solicitante esté en el archivo y sea la clave con la que firma ahora, las dos durante una rotación, y que el `subscriber` se haya reiniciado después de cambiar el archivo |
| `<name> may not sign <type>` | La clave es de confianza, pero su `types` no cubre el tipo de la orden | El `types` de su entrada: las órdenes a este servicio tienen tipos como `transcription.transcribe_media`, no el espacio de nombres del solicitante |
| `its signature by <name> does not hold` | El cuerpo, el tipo o el identificador del mensaje cambiaron después de firmar, o la firma se calculó sobre otra cosa | Que nada cambie el mensaje entre la firma y el envío, y que la firma abarque el JSON canónico de `{"message_id", "payload", "type"}` con el `type` y el `message_id` de AMQP que realmente se envían |
| `a sealed field could not be opened: sealed for a key this service does not hold (<fingerprint>)` | El campo se selló con una clave pública cuya clave privada no está en `EVENT_ENCRYPTION_KEY_FILE`, o esa variable está vacía | La entrada de `transcription` en el archivo de claves de destinatarios del solicitante. Tras una rotación, mantenga la clave privada anterior hasta que no quede ninguna orden sellada con ella |
| `a sealed field could not be opened:` seguido de otro error | El valor sellado se cortó o se modificó, o se selló para otro tipo de mensaje u otro campo | Que el solicitante selle `media.url` para el tipo `transcription.transcribe_media` y la ruta `media.url`, y que nada reescriba el valor por el camino |
| `fields expected sealed came in clear: media.url` | `EVENT_ENCRYPTION_CHECK` es `require` y la dirección llegó en claro | Que el solicitante tenga la entrada de `transcription` en su `EVENT_RECIPIENT_KEYS_FILE` y se haya reiniciado. Use `off` hasta que todos los solicitantes sellen |

Si las órdenes de un solicitante parecen desaparecer, busque primero esta advertencia. [Seguridad](page:concepts/security) explica cada comprobación.

## Memoria y capacidad

| Síntoma | Causa | Qué hacer |
|---|---|---|
| El motor tiene una sola ranura en una máquina grande | La memoria que queda tras los pesos solo admite una transcripción, o el contenedor tiene pocos núcleos | Consulte `GET /v1/operations/engine`; dé más memoria o elija modelos más ligeros |
| El motor se detiene a la fuerza por usar demasiada memoria | Las ranuras, los hilos o el lote se fijaron a mano por encima de lo que cabe, o las cifras de memoria de un modelo de su propio catálogo son demasiado bajas | Elimine `ENGINE_SLOTS`, `ENGINE_THREADS_PER_SLOT` y `ENGINE_BATCH_SIZE`, reduzca `ENGINE_MEMORY_SHARE` o corrija `memory_mb` y `slot_memory_mb` |
| El motor es lento en un nodo compartido de Kubernetes | Sin límite de procesador, el motor cuenta todos los núcleos del nodo y planifica demasiadas ranuras | Defina un límite de procesador o `ENGINE_SLOTS` |
| La carga del nodo se mantiene por encima de sus núcleos | La primera línea del registro del motor, o `thread_budget` en `GET /v1/operations/engine`, indica más hilos que núcleos: las ranuras y las descargas fijadas a mano necesitan más de lo que tiene el contenedor | Reduzca `ENGINE_SLOTS` o `ENGINE_DOWNLOADS`, o elimínelas para que el motor las planifique |
| La primera ventana en un idioma con ruta es lenta | El modelo de la ruta se carga, y se descarga si hace falta, la primera vez que llega su idioma | Nada; las ventanas siguientes no pagan ese coste |
| La caché del motor se llena | Se trabaja con muchos medios largos a la vez; el audio ocupa unos 115 MB por hora | Amplíe la caché (`TRANSCRIPTION_ENGINE_CACHE_SIZE` en Compose, el volumen `cache` en Kubernetes) |

## Dónde seguir

| Necesidad | Página |
|---|---|
| Cola, métricas y registros | [Operación](page:guides/operations) |
| La lista completa de códigos | [Errores](page:reference/errors) |
| Cómo se tratan los fallos y los reinicios | [Cómo funciona](page:concepts/how-it-works#fallos-y-reinicios) |
