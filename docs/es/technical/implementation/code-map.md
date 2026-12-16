---
id: MAP
status: draft
origin: code
sourceOfTruth: code
---

# Mapa del código

| Elemento del modelo | Tipo | Ubicación en el código | Verificado |
| --- | --- | --- | --- |
| Request | tabla | `src/database/prisma/schemas/transcription.prisma` (`request`) | sí |
| Window | tabla | `src/database/prisma/schemas/transcription.prisma` (`media_window`) | sí |
| Transcript | tabla | `src/database/prisma/schemas/transcription.prisma` (`transcript`) | sí |
| Lápida de una solicitud | tabla | `src/database/prisma/schemas/transcription.prisma` (`request_tombstone`) | sí |
| Job | tabla | `src/database/prisma/schemas/operations.prisma` (`process_queue`) | sí |
| Message | tablas | `src/database/prisma/schemas/resilientmq.prisma` | sí |
| Cambios de estado de la solicitud | clase | `src/modules/requests/request-ledger.ts:49` | sí |
| Lados de un fallo | clase | `src/modules/requests/failure-sides.ts:33`, tipos en `src/types/requests/failure.types.d.ts` | sí |
| Paso, espera y motivos del historial | tipos | `src/types/requests/request-progress.types.d.ts` | sí |
| Entrada y lectura de solicitudes | clase | `src/modules/requests/requests.service.ts:33` | sí |
| Comprobación de direcciones | clase | `src/modules/requests/media-address.ts` | sí |
| API HTTP | controladores | `src/modules/requests/transcriptions.controller.ts:20`, `engine-info.controller.ts:11`, `src/modules/operations/operations.controller.ts:10` | sí |
| Órdenes | clase | `src/modules/orders/order-subscriber.service.ts:26`, `order-intake.ts:26` | sí |
| Órdenes que aplica el worker | clases | `src/modules/requests/order-intake.runner.ts:33`, `order-intake-failures.ts:15` | sí |
| Puntos de guardado | función | `src/database/savepoint.ts:16` | sí |
| Ventanas | clase | `src/modules/planning/window-planner.ts` | sí |
| Segmentos, formatos, partes | clases | `src/modules/assembly/` | sí |
| Ejecutores de una solicitud | clases | `src/modules/transcription/` | sí |
| Veredicto ante un error del motor | clase | `src/modules/transcription/engine-outcomes.ts:31` (inyectable) | sí |
| Avisos del motor | clase | `src/modules/transcription/engine-alerts.ts:16` | sí |
| Por qué se omitió un trabajo | clase | `src/modules/transcription/skip-reasons.ts:5`, `request-ended.error.ts:4`, tipos en `src/types/transcription/skip-reason.types.d.ts` | sí |
| Cliente del motor | clase | `src/modules/engine/engine.client.ts` | sí |
| Bandeja de salida y publicador | clases | `src/modules/events/event-outbox.ts:20`, `event-publisher.service.ts:15` | sí |
| Firmas y campos sellados | clases | `src/modules/events/security/` | sí |
| Cola de trabajos | clase | `src/modules/queue/process-queue.service.ts:25` | sí |
| Worker y retención | clases | `src/modules/worker/service.worker.ts:56`, `runners/retention.runner.ts:20` | sí |
| Credenciales y permisos | clases | `src/modules/auth/` | sí |
| Configuración por proceso | esquemas | `src/config/schemas/` | sí |
| Motor de voz | paquete | `engine/speech_engine/` | sí |
| Catálogo de modelos | módulos | `engine/speech_engine/library.py`, `catalogue.py` | sí |
| Contrato de la API HTTP | fichero | `docs/api/openapi.yaml` | sí |
| Contrato de los mensajes | fichero | `docs/api/asyncapi.yaml` | sí |
