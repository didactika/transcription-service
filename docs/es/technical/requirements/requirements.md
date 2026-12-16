---
id: RQ
status: draft
origin: code
sourceOfTruth: code
---

# Catálogo de requisitos

## Funcionales

| ID | Requisito | Prioridad | Origen | Casos de uso |
| --- | --- | --- | --- | --- |
| RF-001 | Un solicitante puede pedir la transcripción de un medio situado en una dirección HTTPS, con su propio `request.uuid`, una `reference`, una prioridad, los idiomas esperados y la forma de los segmentos. | Imprescindible | `TranscriptionsController.create` | UC-001 |
| RF-002 | El servicio encuentra el habla de un medio y su idioma región a región, la transcribe en ventanas que se ejecutan en paralelo y monta segmentos que nunca mezclan dos idiomas. | Imprescindible | `PlanRunner`, `WindowRunner`, `AssemblyRunner` | UC-003 |
| RF-003 | El operador elige el modelo de voz, el modelo que identifica los idiomas y un modelo por idioma, de un catálogo con Cohere Transcribe, Whisper, Parakeet, Canary y otros modelos; si no elige, Cohere Transcribe identifica los idiomas por sí mismo y cualquier otro modelo principal recibe Whisper tiny. | Imprescindible | `engine/speech_engine/catalogue.py`, `library.py` | UC-003 |
| RF-004 | Un solicitante puede leer el estado, lo que la solicitud está haciendo o esperando, el historial, los idiomas y el avance de una solicitud y listar sus solicitudes por estado o por `reference`, página a página. | Imprescindible | `RequestsService.get`, `list` | UC-004 |
| RF-005 | Un solicitante puede leer el resultado como JSON, con palabras si se piden y con los tramos dejados fuera para revisar, como WebVTT, como SubRip o como texto. | Imprescindible | `RequestsService.result`, `RequestViews.result`, `SubtitleFormats` | UC-005 |
| RF-006 | Otro servicio puede pedir una transcripción, dar la dirección de su medio y cancelarla con las órdenes `transcribe_media`, `provide_media` y `cancel_transcription` en el bus de mensajes. | Imprescindible | `OrderSubscriberService`, `OrderIntakeRunner` | UC-002, UC-006 |
| RF-007 | El servicio publica `media_requested`, `transcription_started`, `language_detected`, `transcription_completed`, `transcription_failed`, `transcription_canceled` y `notification_generated`. | Imprescindible | `EventOutbox`, `EventPublisherService` | UC-002, UC-003, UC-008 |
| RF-008 | Una solicitud en la que todavía se está trabajando se puede cancelar por HTTP o por orden; su trabajo se detiene y lo que dejó se olvida. Una solicitud que ya terminó conserva su estado y su resultado. | Imprescindible | `RequestLedger.cancel` | UC-006 |
| RF-009 | Un solicitante puede consultar los idiomas que transcribe el servicio y el modelo de cada uno. | Recomendable | `EngineInfoController.languages` | UC-007 |
| RF-010 | El operador puede leer la salud, la cola, las métricas como JSON o texto de Prometheus, la capacidad del motor y cómo se reparten sus huecos entre las solicitudes. | Imprescindible | `OperationsController`, `EngineInfoController.capacity` | UC-008 |
| RF-011 | El servicio borra resultados, solicitudes, trabajos, registros de llamadas, entradas de auditoría, mensajes y métricas cuando superan su retención; una solicitud borrada deja una lápida que rechaza su `request.uuid` hasta `RETENTION_TOMBSTONE_DAYS`. | Imprescindible | `RetentionRunner` | UC-008 |
| RF-012 | El operador puede crear claves de servicio y las claves que firman y sellan los mensajes con el comando `keys`. | Imprescindible | `main.keys` | UC-009 |
| RF-013 | El motor encuentra los bucles de repetición del modelo de voz, vuelve a decodificar en dos partes un trozo con un bucle y deja fuera lo que vuelve a repetirse; el resultado lista en `review` todos los tramos dejados fuera, la solicitud se completa igualmente y el motor cuenta los bucles encontrados, recuperados y cortados. | Imprescindible | `SpeechEngine._without_loops`, `engine/speech_engine/loops.py`, `AssemblyRunner` | UC-003, UC-005, UC-002 |
| RF-014 | Una orden puede omitir la dirección de su medio: el servicio la pide con `media_requested` cuando llega el turno de la solicitud, la toma de `provide_media`, la vuelve a pedir cuando no llega a tiempo o deja de abrir el medio, y hace fallar la solicitud cuando se agotan las peticiones. | Imprescindible | `MediaRequests`, `RequestsService.provideMedia`, `RequestLedger.giveMedia` | UC-002, UC-003 |
| RF-015 | Un solicitante puede leer los documentos OpenAPI y AsyncAPI del despliegue, como JSON o YAML. | Recomendable | `ContractsController` | UC-010 |

## No funcionales

| ID | Atributo de calidad | Requisito | Medida | Prioridad |
| --- | --- | --- | --- | --- |
| RNF-001 | Rendimiento | El modelo es el único cuello de botella. | Sin modelo, el plano de control atendió unas 650 horas de audio por hora de reloj: 40 solicitudes de un medio de 192 s a la vez se completaron en 11,9 s en una estación de trabajo de 32 núcleos | Imprescindible |
| RNF-002 | Fiabilidad | Un fallo repite como mucho las ventanas que estaban en curso, y ningún trabajo se hace dos veces. | Worker y motor detenidos a la fuerza durante 12 transcripciones: las 12 terminaron con un resultado y un `transcription_completed` cada una | Imprescindible |
| RNF-003 | Capacidad | El motor nunca se queda sin memoria; admite trabajo por huecos dentro de `ENGINE_MEMORY_SHARE` y responde `429` cuando está lleno. | `engine/speech_engine/capacity.py`, `admission.py` | Imprescindible |
| RNF-004 | Seguridad | El servicio no lee ninguna dirección que no deba y el motor no tiene puerto público. | Comprobación de direcciones en la API y en el motor; motor accesible solo con su token en la red interna | Imprescindible |
| RNF-005 | Seguridad | Todas las rutas salvo las de salud necesitan una clave de servicio o un token con su permiso; las solicitudes se limitan por identidad y las autenticaciones fallidas por dirección. | `AuthGuard`, `@RequireScope`, `RequestLimiter` | Imprescindible |
| RNF-006 | Seguridad | Los mensajes se pueden firmar, comprobar y llevar campos sellados, cada cosa por separado y solo si se configura. | `EVENT_SIGNING_KEY_FILE`, `EVENT_SIGNATURE_CHECK`, `EVENT_ENCRYPTION_CHECK` | Recomendable |
| RNF-007 | Privacidad | La dirección de un medio se olvida al cerrarse su solicitud, los resultados se borran tras `RESULT_RETENTION_HOURS` y el registro de auditoría nunca guarda contenido ni credenciales. | `RequestLedger`, `RetentionRunner`, `AuditService` | Imprescindible |
| RNF-008 | Operabilidad | Cada proceso valida solo las variables que lee y se detiene al arrancar con todos los problemas listados. | `src/config/environment.validator.ts` | Imprescindible |
| RNF-009 | Interoperabilidad | La API HTTP sigue OpenAPI 3.1 y los mensajes AsyncAPI 3.0, y las pruebas contrastan el servicio con ambos. | `docs/api/openapi.yaml`, `docs/api/asyncapi.yaml`, `tests/contract/` | Imprescindible |
| RNF-010 | Precisión | Un bucle de repetición del modelo de voz nunca llega al resultado como texto; se conservan las repeticiones reales de quien habla. | `ENGINE_LOOP_REPEATS` 10 por defecto: una palabra dicha ocho veces pasa, la misma palabra veinte veces es un bucle (`engine/tests/test_loops.py`) | Imprescindible |
