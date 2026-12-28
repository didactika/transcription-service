---
id: MAP
status: draft
origin: code
sourceOfTruth: code
---

# Mapa del código

| Elemento del modelo | Tipo | Ubicación en el código | Verificado |
| --- | --- | --- | --- |
| Solicitud | tabla | `src/database/prisma/schemas/transcription.prisma` (`request`) | sí |
| Ventana | tabla | `src/database/prisma/schemas/transcription.prisma` (`media_window`, con `review`) | sí |
| Transcripción | tabla | `src/database/prisma/schemas/transcription.prisma` (`transcript`, con `review`) | sí |
| Tramo de revisión | tipo | `src/types/transcription/transcription.types.d.ts` (`ReviewRange`, `ReviewReason`) | sí |
| Lápida de una solicitud | tabla | `src/database/prisma/schemas/transcription.prisma` (`request_tombstone`) | sí |
| Trabajo | tabla | `src/database/prisma/schemas/operations.prisma` (`process_queue`) | sí |
| Mensaje | tablas | `src/database/prisma/schemas/resilientmq.prisma` | sí |
| Cambios de estado de la solicitud | clase | `src/modules/requests/request-ledger.ts:56` | sí |
| Lados de un fallo | clase | `src/modules/requests/failure-sides.ts:35`, tipos en `src/types/requests/failure.types.d.ts` | sí |
| Paso, espera y motivos del historial | tipos | `src/types/requests/request-progress.types.d.ts` | sí |
| Entrada y lectura de solicitudes | clase | `src/modules/requests/requests.service.ts:34` | sí |
| Vistas de la API | clase | `src/modules/requests/request.views.ts:9` | sí |
| Comprobación de direcciones | clase | `src/modules/requests/media-address.ts:12` | sí |
| Opciones de una transcripción (`transcript_mode`, `region_max_seconds`) | clases | `src/modules/requests/request.schemas.ts:46`, `src/modules/requests/options-check.ts:22`, `src/modules/engine/engine-call-options.ts:5`, `src/modules/engine/engine.client.ts:168`; en el motor `engine/speech_engine/catalogue.py:332`, `engine/speech_engine/catalogue.py:348` y las declaraciones de `engine/speech_engine/library.py` | sí |
| API HTTP | controladores | `src/modules/requests/transcriptions.controller.ts:21`, `src/modules/requests/engine-info.controller.ts:12`, `src/modules/operations/operations.controller.ts:10`, `src/modules/contracts/contracts.controller.ts:12` | sí |
| Órdenes | clases | `src/modules/orders/order-subscriber.service.ts:28`, `src/modules/orders/order-intake.ts:26` | sí |
| Órdenes que aplica el worker | clases | `src/modules/requests/order-intake.runner.ts:33`, `src/modules/requests/order-intake-failures.ts:15` | sí |
| Medio pedido, vuelto a pedir y barrido | clase | `src/modules/transcription/media-requests.ts:24` | sí |
| Puntos de guardado | función | `src/database/savepoint.ts:16` | sí |
| Ventanas | clase | `src/modules/planning/window-planner.ts:9` | sí |
| Segmentos, formatos, partes | clases | `src/modules/assembly/segment-builder.ts:19`, `src/modules/assembly/subtitle-formats.ts:6`, `src/modules/assembly/transcript-parts.ts:15` | sí |
| Ejecutores de una solicitud | clases | `src/modules/transcription/plan.runner.ts:28`, `src/modules/transcription/window.runner.ts:34`, `src/modules/transcription/assembly.runner.ts:28`, `src/modules/transcription/media-release.runner.ts:15` | sí |
| Veredicto ante un error del motor | clase | `src/modules/transcription/engine-outcomes.ts:31` (inyectable) | sí |
| Alertas del motor | clase | `src/modules/transcription/engine-alerts.ts:16` | sí |
| Por qué se omitió un trabajo | clase | `src/modules/transcription/skip-reasons.ts:5`, `src/modules/transcription/request-ended.error.ts:4`, tipos en `src/types/transcription/skip-reason.types.d.ts` | sí |
| Cliente del motor | clase | `src/modules/engine/engine.client.ts:67` | sí |
| Reparto de los huecos | clase | `src/modules/engine/engine-scheduling.ts:26` | sí |
| Bandeja de salida y publicador | clases | `src/modules/events/event-outbox.ts:20`, `src/modules/events/event-publisher.service.ts:15` | sí |
| Firmas y campos sellados | clases | `src/modules/events/security/` | sí |
| Cola de trabajos | clase | `src/modules/queue/process-queue.service.ts:25` | sí |
| Worker y retención | clases | `src/modules/worker/service.worker.ts:64`, `src/modules/worker/runners/retention.runner.ts:20` | sí |
| Contratos servidos | clase | `src/modules/contracts/contract-documents.ts:17` | sí |
| Credenciales y permisos | clases | `src/modules/auth/` | sí |
| Configuración por proceso | esquemas | `src/config/schemas/` | sí |
| Motor de voz | clase | `engine/speech_engine/engine.py:50` | sí |
| Bucles de repetición | módulo | `engine/speech_engine/loops.py:37` (`find_loops`), `engine/speech_engine/engine.py:215` (`_without_loops`), `engine/speech_engine/config.py:128` (`ENGINE_LOOP_REPEATS`) | sí |
| Catálogo de modelos | módulos | `engine/speech_engine/library.py`, `engine/speech_engine/catalogue.py:127` (`select`) | sí |
| Interfaz del motor | módulo | `engine/speech_engine/server.py:39` | sí |
| Contrato de la API HTTP | fichero | `docs/api/openapi.yaml` | sí |
| Contrato de los mensajes | fichero | `docs/api/asyncapi.yaml` | sí |
