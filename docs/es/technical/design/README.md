---
id: DES
status: draft
origin: code
sourceOfTruth: code
---

# Diseño

## Arquitectura

El servicio tiene dos mitades. El **plano de control**, en TypeScript con NestJS y Fastify, recibe las solicitudes, mantiene la cola de trabajo en PostgreSQL y publica los eventos. El **motor de voz**, en Python, es la única parte que toca el audio y los modelos. Las dos se comunican por HTTP mediante una interfaz interna, `engine/v1`, protegida por un token compartido.

El plano de control es una sola imagen que se ejecuta como procesos separados. Cada uno carga solo los módulos que usa y valida solo las variables que lee:

| Proceso | Punto de entrada | Qué hace |
| --- | --- | --- |
| `api` | `src/main.api.ts` | Sirve la API HTTP: pide, sigue, lee y cancela transcripciones; rutas de operaciones. |
| `subscriber` | `src/main.subscriber.ts` | Consume las órdenes del bus y las anota para el worker como trabajos `ORDER_INTAKE`; ante una señal deja de tomar mensajes antes de escribir las órdenes que tiene en mano. |
| `worker` | `src/main.worker.ts` | Ejecuta los trabajos de la cola: órdenes, planificaciones, ventanas, montajes, liberaciones y retención. |
| `publisher` | `src/main.publisher.ts` | Envía al bus los eventos guardados en la bandeja de salida. |
| `keys` | `src/main.keys.ts` | Crea claves, las imprime y termina. |

Tres rasgos dan forma al diseño. Primero, el trabajo de una solicitud **se divide en trabajos** guardados en la base de datos, así que un fallo repite una ventana, las ventanas de un medio se ejecutan en paralelo en cada hueco libre y cualquier worker puede tomar cualquier trabajo. Segundo, **los eventos se guardan en la transacción de su cambio** (la bandeja de salida) y se envían después, así que un evento nunca anuncia un cambio deshecho y un bus caído no pierde nada. Tercero, **el motor admite trabajo por huecos y por un presupuesto de memoria** y responde `429` cuando está lleno, así que el plano de control espera en lugar de que el motor se quede sin memoria.

El código se organiza por funcionalidad en `src/modules`, y cada `interface` y `type` vive en un fichero de declaraciones `src/types/<feature>/<name>.types.d.ts` (tests: `tests/support/types/`); los valores de ejecución, como los esquemas zod y las constantes, se quedan en su módulo y los tipos los referencian con `import type`.

| Módulo | Responsabilidad |
| --- | --- |
| `auth`, `audit` | Claves de servicio y tokens con permisos; quién hizo qué, y cada rechazo. |
| `requests` | Pedir, cancelar y leer transcripciones, y aplicar las órdenes; `RequestLedger` mueve una solicitud entre estados; `FailureSides` distingue una solicitud rechazada de una fallida. |
| `orders` | El consumidor de las órdenes y `OrderIntake`, que las anota para el worker. |
| `planning`, `assembly` | Ventanas, segmentos, formatos de subtítulos y partes de un resultado. |
| `engine` | `EngineClient`, el cliente de `engine/v1`; cada llamada queda registrada. |
| `transcription` | Los ejecutores de los trabajos de una solicitud; `MediaRequests` pide el medio de una orden y barre las peticiones sin respuesta; `EngineOutcomes` decide si una llamada fallida significa esperar, reintentar o fallar, y `EngineAlerts` lanza las alertas del motor. |
| `events` | Bandeja de salida, publicador, firmas y campos sellados. |
| `queue`, `worker` | La cola de trabajos en PostgreSQL y el worker que pasa cada tipo a su ejecutor. |
| `operations` | Salud, cola y métricas. |
| `contracts` | Sirve los documentos OpenAPI y AsyncAPI del despliegue. |
| `extensions` | Módulos de API que añade un despliegue y nombra en `EXTENSION_MODULES`. El servicio no trae ninguno. |

El motor, en `engine/speech_engine`, tiene estas partes:

| Parte | Qué hace |
| --- | --- |
| `media` | Vuelve a comprobar la dirección y hace que ffmpeg lea solo el audio, en un canal a 16 kHz. |
| `vad`, `regions` | Encuentran las regiones con habla y el idioma de cada una, a partir de sus primeros `LANGUAGE_SAMPLE_SECONDS`. |
| `library`, `catalogue` | Los modelos que conoce el motor y los elegidos en la configuración. |
| `models` | Un adaptador por familia de modelos (`cohere`, `whisper`, `onnx-asr`, `prompted`, y `fake` para pruebas); `weights` descarga los pesos en la revisión exacta del catálogo. |
| `capacity`, `admission` | Planifican huecos, hilos y tamaño de lote dentro de `ENGINE_MEMORY_SHARE`, y rechazan trabajo cuando está lleno. |
| `cache` | El audio de cada medio preparado, que se borra al liberarlo o pasado `ENGINE_CACHE_TTL_SECONDS`. |
| `engine`, `server` | Preparan un medio, transcriben una ventana y lo liberan; las rutas de `engine/v1` y los contadores de `/metrics`. |
| `loops` | Encuentra los bucles de repetición de un modelo en las palabras de un trozo (`ENGINE_LOOP_REPEATS`), dónde partir el trozo para volver a decodificarlo y las palabras que quedan una vez cortado un bucle; `SpeechEngine._without_loops` lo usa. |

## Clases de diseño

![Clases de diseño](./class-diagram.svg)

![Clases de diseño: órdenes](./class-diagram-orders.svg)

![Clases de diseño: operaciones y contratos](./class-diagram-operations.svg)

![Clases de diseño: transcripción](./class-diagram-transcription.svg)

![Clases de diseño: worker](./class-diagram-worker.svg)

![Clases de diseño: eventos](./class-diagram-events.svg)

![Clases de diseño: motor de voz](./class-diagram-engine.svg)

## Componentes

![Componentes](./components/components.svg)

## Despliegue

![Despliegue](./deployment/deployment.svg)

Las mismas imágenes se ejecutan con Docker Compose (`etc/compose/docker-compose.yaml`) y con Kubernetes (`etc/kubernetes/base`). En Kubernetes cada proceso tiene su deployment, el motor guarda sus modelos en un volumen persistente, un job aplica las migraciones y una política de red deja el motor accesible solo desde el plano de control.

## Modelo de datos

![Modelo de datos](./data-model/data-model.svg)

![Modelo de datos: tablas de apoyo](./data-model/data-model-supporting.svg)

| Esquema | Tabla | Guarda | Hasta |
| --- | --- | --- | --- |
| `transcription` | `request` | Cada solicitud: quién la pidió, su `reference`, la dirección, las opciones, el estado, su paso y lo que espera, el historial, los idiomas, el avance y el fallo. | `RETENTION_REQUEST_DAYS` después de terminar |
| `transcription` | `media_window` | Cada ventana de una solicitud en curso: sus regiones y, cuando termina, sus palabras, el modelo de cada idioma y `review`, los tramos que el motor dejó fuera. | El montaje, un fallo o una cancelación |
| `transcription` | `transcript` | El resultado: segmentos, palabras si se pidieron, huella, `review` (los tramos dejados fuera, `[]` cuando no hay ninguno), modelos y tiempo de cálculo. | `RESULT_RETENTION_HOURS` después de completarse |
| `transcription` | `request_tombstone` | Lo que queda de una solicitud pasada su retención: `uuid`, propietario, estado y hora de fin, para rechazar de nuevo su `request.uuid`. | `RETENTION_TOMBSTONE_DAYS` |
| `operations` | `process_queue` | Los trabajos con su estado, intentos, disponibilidad y reserva. | `RETENTION_FINISHED_JOB_DAYS` o `RETENTION_FAILED_JOB_DAYS` |
| `operations` | `engine_call` | Cada llamada al motor, en una sola fila aunque se intente varias veces: estado (`started`, `retrying`, `completed`, `failed`), intentos, ruta, resultado y `durationMs`. | `RETENTION_ENGINE_CALL_DAYS` |
| `operations` | `audit_log` | Quién pidió o canceló qué, y cada rechazo. Nunca contenido ni credenciales. | `RETENTION_AUDIT_DAYS` |
| `resilientmq` | `inbox_events`, `outbox_events`, `metric_events` | Órdenes recibidas, eventos por publicar y métricas de la librería de mensajería. | `RETENTION_MESSAGE_DAYS`, `RETENTION_METRIC_DAYS` |

En `public` solo vive la tabla de migraciones aplicadas, `_prisma_migrations`. Las ventanas y los resultados apuntan a su solicitud con `ON DELETE CASCADE`. La huella de un resultado se calcula sobre el JSON canónico de sus segmentos, porque PostgreSQL reordena las claves de un `jsonb`. Las columnas `review` de `media_window` y `transcript` (`jsonb`, `NOT NULL`, por defecto `[]`) las añadió la migración `20261216233000_transcript_review`, que solo añade columnas.

## Realizaciones de los casos de uso

| ID | Caso de uso | Secuencia |
| --- | --- | --- |
| UC-001 | [Pedir una transcripción](./use-cases/requestTranscription/README.md) | [secuencia](./use-cases/requestTranscription/sequence.svg), [el guardado](./use-cases/requestTranscription/sequence-store.svg) |
| UC-002 | [Pedir una transcripción por el bus](./use-cases/orderTranscription/README.md) | [secuencia](./use-cases/orderTranscription/sequence.svg), [la aplicación](./use-cases/orderTranscription/sequence-apply.svg), [el medio](./use-cases/orderTranscription/sequence-media.svg), [los eventos](./use-cases/orderTranscription/sequence-events.svg) |
| UC-003 | [Transcribir un medio](./use-cases/transcribeMedium/README.md) | [secuencia](./use-cases/transcribeMedium/sequence.svg), [las ventanas](./use-cases/transcribeMedium/sequence-windows.svg), [el ensamblado](./use-cases/transcribeMedium/sequence-assembly.svg) |
| UC-004 | [Seguir las transcripciones](./use-cases/followTranscription/README.md) | [secuencia](./use-cases/followTranscription/sequence.svg) |
| UC-005 | [Leer un resultado](./use-cases/readResult/README.md) | [secuencia](./use-cases/readResult/sequence.svg) |
| UC-006 | [Cancelar una transcripción](./use-cases/cancelTranscription/README.md) | [secuencia](./use-cases/cancelTranscription/sequence.svg) |
| UC-007 | [Consultar los idiomas](./use-cases/listLanguages/README.md) | [secuencia](./use-cases/listLanguages/sequence.svg) |
| UC-008 | [Operar el servicio](./use-cases/operateService/README.md) | [secuencia](./use-cases/operateService/sequence.svg), [en segundo plano](./use-cases/operateService/sequence-background.svg) |
| UC-009 | [Crear claves](./use-cases/createKeys/README.md) | [secuencia](./use-cases/createKeys/sequence.svg) |
| UC-010 | [Leer los contratos](./use-cases/readContracts/README.md) | [secuencia](./use-cases/readContracts/sequence.svg) |
