---
title: Arquitectura
summary: Los procesos del servicio y cómo se comunican, los módulos del plano de control, las partes del motor de voz, la vida de una solicitud y qué ocurre cuando falla una parte.
order: 10
---

# Arquitectura

El servicio tiene dos mitades. El *plano de control*, escrito en TypeScript, recibe las solicitudes, mantiene la cola de trabajo y publica los eventos. El *motor de voz*, escrito en Python, es la única parte que toca el audio y los modelos. Las dos se comunican por HTTP, mediante una API interna llamada `engine/v1`.

## Procesos

El plano de control es una imagen que se ejecuta como cuatro procesos. Cada proceso carga solo los módulos que usa y valida solo las variables que lee. El motor tiene su propia imagen, y una imagen de migración prepara la base de datos.

![Los procesos del servicio y con qué se comunica cada uno](./architecture-processes.svg)

| Proceso | Qué hace | Se comunica con |
|---|---|---|
| `api` | Sirve la API HTTP: solicita, sigue, lee y cancela transcripciones; rutas de operación | La base de datos; el motor, para su capacidad y sus idiomas |
| `subscriber` | Consume las órdenes del bus de mensajes y las convierte en solicitudes | El bus de mensajes; la base de datos |
| `worker` | Toma trabajos de la cola: planes, ventanas, ensamblados, liberaciones y retención | La base de datos; el motor |
| `publisher` | Envía al bus de mensajes los eventos guardados en la bandeja de salida | La base de datos; el bus de mensajes |
| `engine` | Lee el audio, localiza el habla y sus idiomas, y transcribe | El host del medio, solo para el audio |

La misma imagen contiene también `keys`, un comando que crea claves de servicio y termina.

Dos términos de la tabla:

- La *bandeja de salida* (outbox) es una tabla en la que un evento se guarda en la misma transacción que el cambio que anuncia. El `publisher` lo envía después, de modo que un evento existe si y solo si su cambio se guardó.
- La *bandeja de entrada* (inbox) es una tabla en la que se registra cada orden cuando llega, de modo que una orden entregada dos veces se trata una sola vez.

## Módulos del plano de control

El código está organizado por funcionalidad, bajo `src/modules`.

| Módulo | Responsabilidad |
|---|---|
| `auth`, `audit` | Claves de servicio y JWT con ámbitos; quién hizo qué, y cada rechazo |
| `requests` | Solicitar, cancelar y leer transcripciones, sea cual sea la vía por la que lleguen. `RequestLedger` es el único lugar que mueve una solicitud entre estados, con su historial y sus eventos |
| `orders` | El `subscriber`: valida las órdenes y las entrega a `requests` |
| `planning` | `WindowPlanner` corta las regiones de habla en ventanas |
| `assembly` | `SegmentBuilder` forma los segmentos, `SubtitleFormats` escribe WebVTT, SubRip y texto, y `TranscriptParts` calcula la huella y divide los resultados en partes |
| `engine` | `EngineClient`, el cliente de `engine/v1`: cada llamada se registra y cada error se clasifica |
| `transcription` | Los ejecutores de los trabajos `TRANSCRIPTION_PLAN`, `TRANSCRIPTION_WINDOW`, `TRANSCRIPTION_ASSEMBLY` y `MEDIA_RELEASE`. `EngineOutcomes` decide si una llamada fallida significa esperar, reintentar o fallar |
| `events` | `EventOutbox` escribe los eventos en la transacción del cambio; el `publisher` los envía |
| `queue`, `worker` | La cola de trabajos guardada en PostgreSQL y el worker que dirige cada tipo de trabajo a su ejecutor. El worker ejecuta también el trabajo de retención |
| `operations` | Estado de salud, cola y métricas |
| `extensions` | El punto de extensión: módulos de la API que un despliegue añade en su propia carpeta y nombra en `EXTENSION_MODULES`. El servicio no incluye ninguno |

Cada `interface` y cada `type` vive en `src/types/<feature>/`, nunca dentro de las clases que lo usan.

## La vida de una solicitud

Una solicitud pasa por estos estados. `completed`, `failed` y `canceled` son finales, salvo que una solicitud completada todavía puede cancelarse, lo que borra su resultado.

![Los estados de una solicitud y los cambios entre ellos](./architecture-request-states.svg)

El trabajo de una solicitud se divide en trabajos, de modo que un fallo repite un trabajo y no el medio entero.

![Las llamadas entre el worker, el motor y la base de datos para una solicitud](./architecture-request-sequence.svg)

| Paso | Trabajo | Qué ocurre |
|---|---|---|
| Plan | `TRANSCRIPTION_PLAN` | El motor lee el audio y devuelve las regiones de habla con sus idiomas. El worker las corta en ventanas y pone en cola un trabajo por ventana, en una sola transacción |
| Ventanas | `TRANSCRIPTION_WINDOW` | Cada ventana se transcribe por separado, en cualquier orden y en cualquier worker. La última pone en cola el ensamblado |
| Ensamblado | `TRANSCRIPTION_ASSEMBLY` | Las palabras de todas las ventanas se convierten en segmentos. El resultado, el estado completado, el trabajo de liberación y el evento `transcription_completed` se guardan en una sola transacción |
| Liberación | `MEDIA_RELEASE` | El motor elimina su copia del audio |

## El motor

El motor vive en `engine/`, en el paquete `speech_engine`.

| Parte | Qué hace |
|---|---|
| `media` | Comprueba de nuevo la dirección (HTTPS, lista de hosts permitidos, que cada dirección resuelta sea pública, cada redirección) y hace que ffmpeg lea solo el audio, como un canal a 16 kHz, con una lista cerrada de protocolos y límites de duración y de tiempo |
| `vad`, `regions` | Localizan las regiones de habla, con Silero VAD o por el volumen, e identifican el idioma de cada una a partir de sus primeros `LANGUAGE_SAMPLE_SECONDS`, dando a las regiones cortas el idioma que las rodea |
| `library`, `catalogue` | Los modelos que conoce el motor y los elegidos: el modelo principal (`ENGINE_MODEL`), el modelo de idiomas (`ENGINE_LANGUAGE_MODEL`) y un modelo para algunos idiomas (`ENGINE_LANGUAGE_ROUTES`). `MODELS_FILE` sustituye la lista incorporada |
| `models` | Un adaptador por familia de modelos: `cohere`, `whisper`, `onnx-asr` y `prompted`, más `fake` para las pruebas. `weights` descarga los pesos en la revisión exacta del catálogo |
| `capacity`, `admission` | Miden los núcleos y la memoria del contenedor, planifican ranuras, hilos y tamaño de lote dentro de `ENGINE_MEMORY_SHARE`, y responden `429` cuando todas las ranuras están ocupadas |
| `cache` | El audio de cada medio preparado, mapeado en memoria, que se elimina al liberarlo o cuando vence su tiempo |
| `engine` | Prepara un medio y transcribe una ventana: agrupa las regiones por idioma, las ordena por duración y las entrega al modelo en lotes |
| `server` | `engine/v1`: estado de salud, capacidad, preparación, transcripción, liberación y métricas. Un token en todas las rutas salvo la de estado de salud |

El modelo principal y el modelo de idiomas se cargan cuando arranca el motor, y este no está listo hasta que ambos están en memoria. Un modelo nombrado solo en una ruta se carga la primera vez que llega una región en su idioma.

El modelo de idiomas es el modelo principal cuando este es Cohere Transcribe. Junto a cualquier otro modelo principal, el motor carga Whisper tiny para esta tarea, salvo que `ENGINE_LANGUAGE_MODEL` nombre otro.

## Robustez

| Fallo | Qué ocurre |
|---|---|
| El worker muere | Sus trabajos siguen reservados hasta que caduca su reserva, a los cinco minutos, y otro worker los toma. Solo se repiten esos trabajos |
| El motor muere o se reinicia | Las llamadas fallan y se reintentan. Una ventana cuyo medio perdió el motor hace que este lo prepare de nuevo |
| El motor está lleno | `429`: el trabajo espera el tiempo que indicó el motor, sin gastar un intento |
| El bus de mensajes está caído | Los eventos permanecen en la bandeja de salida hasta que el `publisher` puede enviarlos. Las órdenes esperan en el bus |
| Una orden se repite | La bandeja de entrada y `request.uuid` hacen que no se haga nada dos veces |
| Llega una cancelación durante el trabajo | Cada ejecutor comprueba el estado en la misma sentencia que lo cambia. Los trabajos tardíos se omiten |

Una *reserva* (lease) es el tiempo durante el cual un trabajo pertenece al worker que lo tomó. El worker la prolonga mientras trabaja.

## Documentos relacionados

- [Datos](./data.md) describe las tablas que leen y escriben estos procesos.
- [Decisiones](./decisions.md) da el motivo de cada elección que se muestra aquí.
- [Casos de uso](../requirements/use-cases.md) enumera lo que deben lograr los procesos.
