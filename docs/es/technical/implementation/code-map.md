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
| Job | tabla | `src/database/prisma/schemas/operations.prisma` (`process_queue`) | sí |
| Message | tablas | `src/database/prisma/schemas/resilientmq.prisma` | sí |
| Cambios de estado de la solicitud | clase | `src/modules/requests/request-ledger.ts:24` | sí |
| Entrada y lectura de solicitudes | clase | `src/modules/requests/requests.service.ts:30` | sí |
| Comprobación de direcciones | clase | `src/modules/requests/media-address.ts` | sí |
| API HTTP | controladores | `src/modules/requests/transcriptions.controller.ts:17`, `engine-info.controller.ts:11`, `src/modules/operations/operations.controller.ts:10` | sí |
| Órdenes | clase | `src/modules/orders/order-subscriber.service.ts:24` | sí |
| Ventanas | clase | `src/modules/planning/window-planner.ts` | sí |
| Segmentos, formatos, partes | clases | `src/modules/assembly/` | sí |
| Ejecutores de una solicitud | clases | `src/modules/transcription/` | sí |
| Cliente del motor | clase | `src/modules/engine/engine.client.ts` | sí |
| Bandeja de salida y publicador | clases | `src/modules/events/event-outbox.ts:20`, `event-publisher.service.ts:13` | sí |
| Firmas y campos sellados | clases | `src/modules/events/security/` | sí |
| Cola de trabajos | clase | `src/modules/queue/process-queue.service.ts:24` | sí |
| Worker y retención | clases | `src/modules/worker/service.worker.ts:48`, `runners/retention.runner.ts:17` | sí |
| Credenciales y permisos | clases | `src/modules/auth/` | sí |
| Configuración por proceso | esquemas | `src/config/schemas/` | sí |
| Motor de voz | paquete | `engine/speech_engine/` | sí |
| Catálogo de modelos | módulos | `engine/speech_engine/library.py`, `catalogue.py` | sí |
| Contrato de la API HTTP | fichero | `docs/api/openapi.yaml` | sí |
| Contrato de los mensajes | fichero | `docs/api/asyncapi.yaml` | sí |
