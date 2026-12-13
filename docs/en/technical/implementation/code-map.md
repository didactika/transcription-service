---
id: MAP
status: draft
origin: code
sourceOfTruth: code
---

# Code map

| Model element | Kind | Code location | Verified |
| --- | --- | --- | --- |
| Request | table | `src/database/prisma/schemas/transcription.prisma` (`request`) | yes |
| Window | table | `src/database/prisma/schemas/transcription.prisma` (`media_window`) | yes |
| Transcript | table | `src/database/prisma/schemas/transcription.prisma` (`transcript`) | yes |
| Job | table | `src/database/prisma/schemas/operations.prisma` (`process_queue`) | yes |
| Message | tables | `src/database/prisma/schemas/resilientmq.prisma` | yes |
| Request status changes | class | `src/modules/requests/request-ledger.ts:24` | yes |
| Request intake and reading | class | `src/modules/requests/requests.service.ts:30` | yes |
| Address check | class | `src/modules/requests/media-address.ts` | yes |
| HTTP API | controllers | `src/modules/requests/transcriptions.controller.ts:17`, `engine-info.controller.ts:11`, `src/modules/operations/operations.controller.ts:10` | yes |
| Orders | class | `src/modules/orders/order-subscriber.service.ts:24` | yes |
| Windows | class | `src/modules/planning/window-planner.ts` | yes |
| Segments, formats, parts | classes | `src/modules/assembly/` | yes |
| Runners of a request | classes | `src/modules/transcription/` | yes |
| Client of the engine | class | `src/modules/engine/engine.client.ts` | yes |
| Outbox and publisher | classes | `src/modules/events/event-outbox.ts:20`, `event-publisher.service.ts:13` | yes |
| Signatures and sealed fields | classes | `src/modules/events/security/` | yes |
| Job queue | class | `src/modules/queue/process-queue.service.ts:24` | yes |
| Worker and retention | classes | `src/modules/worker/service.worker.ts:48`, `runners/retention.runner.ts:17` | yes |
| Credentials and scopes | classes | `src/modules/auth/` | yes |
| Configuration per process | schemas | `src/config/schemas/` | yes |
| Speech engine | package | `engine/speech_engine/` | yes |
| Catalogue of models | modules | `engine/speech_engine/library.py`, `catalogue.py` | yes |
| HTTP API contract | file | `docs/api/openapi.yaml` | yes |
| Messages contract | file | `docs/api/asyncapi.yaml` | yes |
