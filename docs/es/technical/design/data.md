---
title: Datos
summary: Los esquemas y las tablas PostgreSQL del servicio, qué guarda cada una, las relaciones entre ellas y cuánto tiempo vive cada registro.
order: 20
---

# Datos

El servicio guarda sus datos en una base de datos PostgreSQL con tres esquemas. Solo la tabla de migraciones aplicadas, `_prisma_migrations`, vive en `public`.

| Esquema | Contiene |
|---|---|
| `transcription` | Las solicitudes, sus ventanas y sus resultados |
| `operations` | La cola de trabajos, el registro de llamadas al motor, el registro de auditoría y las marcas de registros eliminados |
| `resilientmq` | La bandeja de entrada de órdenes, la bandeja de salida de eventos y las métricas de la biblioteca de mensajería |

## El esquema `transcription`

![Las tablas del esquema transcription y sus relaciones](./data-model.svg)

| Tabla | Guarda | Hasta |
|---|---|---|
| `request` | Cada solicitud: quién la pidió (`owner`, `source`), su `reference`, la dirección del medio, sus opciones, su estado e historial, sus idiomas, su avance y su fallo | `RETENTION_REQUEST_DAYS` después de terminar |
| `media_window` | Cada ventana de una solicitud en transcripción: sus regiones con sus idiomas y, una vez hecha, sus palabras | El ensamblado, un fallo o una cancelación |
| `transcript` | El resultado: segmentos, palabras cuando se pidieron, huella, modelos y tiempo de cálculo | `RESULT_RETENTION_HOURS` después de completarse, o una cancelación |

Notas:

- La dirección del medio (`media_url`) se olvida una vez cerrada la solicitud. Solo se conserva su host (`media_host`).
- Las ventanas y los resultados desaparecen con su solicitud: ambos la referencian con `ON DELETE CASCADE`.
- La clave de `media_window` es la solicitud y la posición de la ventana (`request_uuid`, `index`). Una solicitud tiene como máximo un `transcript`.
- `status` de una solicitud es uno de `QUEUED`, `PLANNING`, `TRANSCRIBING`, `ASSEMBLING`, `COMPLETED`, `FAILED` y `CANCELED`. La API los muestra en minúsculas.
- `sha256` y `bytes` de un resultado son la huella y el tamaño del JSON canónico de sus segmentos. PostgreSQL reordena las claves de un `jsonb`, así que la forma canónica da la misma huella a todos los lectores.
- `RequestLedger` es el único código que cambia el estado de una solicitud: cada cambio está condicionado al estado observado y escribe el historial en la misma sentencia.

## El esquema `operations`

| Tabla | Guarda | Hasta |
|---|---|---|
| `process_queue` | Los trabajos: planes, ventanas, ensamblados, liberaciones y retención, cada uno con su estado, sus intentos, cuándo queda disponible y qué worker lo tiene | `RETENTION_FINISHED_JOB_DAYS` para los trabajos terminados, `RETENTION_FAILED_JOB_DAYS` para los fallidos |
| `webservice_log` | Cada llamada al motor: ruta, resultado y `durationMs` | `RETENTION_OUTBOUND_CALL_DAYS` |
| `audit_log` | Quién solicitó o canceló qué, y cada rechazo. Nunca contenido, nunca una credencial | `RETENTION_AUDIT_DAYS` |
| `deleted_record` | Marcas de registros eliminados, para que un mensaje tardío no los haga reaparecer | Su propia caducidad |

Los tipos de trabajo de `process_queue` son `TRANSCRIPTION_PLAN`, `TRANSCRIPTION_WINDOW`, `TRANSCRIPTION_ASSEMBLY`, `MEDIA_RELEASE` y `RETENTION_CLEANUP`.

## El esquema `resilientmq`

Las tablas de la biblioteca de mensajería: `inbox_events` para las órdenes recibidas, `outbox_events` para los eventos que se van a publicar y `metric_events` para sus métricas. Los mensajes se conservan `RETENTION_MESSAGE_DAYS` y las métricas `RETENTION_METRIC_DAYS`.

## Documentos relacionados

- [Arquitectura](./architecture.md) muestra qué proceso escribe cada tabla.