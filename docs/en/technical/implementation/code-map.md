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
| Tombstone of a request | table | `src/database/prisma/schemas/transcription.prisma` (`request_tombstone`) | yes |
| Job | table | `src/database/prisma/schemas/operations.prisma` (`process_queue`) | yes |
| Message | tables | `src/database/prisma/schemas/resilientmq.prisma` | yes |
| Request status changes | class | `src/modules/requests/request-ledger.ts:49` | yes |
| Sides of a failure | class | `src/modules/requests/failure-sides.ts:33`, types in `src/types/requests/failure.types.d.ts` | yes |
| Stage, wait and history reasons | types | `src/types/requests/request-progress.types.d.ts` | yes |
| Request intake and reading | class | `src/modules/requests/requests.service.ts:33` | yes |
| Address check | class | `src/modules/requests/media-address.ts` | yes |
| HTTP API | controllers | `src/modules/requests/transcriptions.controller.ts:20`, `engine-info.controller.ts:11`, `src/modules/operations/operations.controller.ts:10` | yes |
| Orders | class | `src/modules/orders/order-subscriber.service.ts:26`, `order-intake.ts:26` | yes |
| Orders applied by the worker | classes | `src/modules/requests/order-intake.runner.ts:33`, `order-intake-failures.ts:15` | yes |
| Savepoints | function | `src/database/savepoint.ts:16` | yes |
| Windows | class | `src/modules/planning/window-planner.ts` | yes |
| Segments, formats, parts | classes | `src/modules/assembly/` | yes |
| Runners of a request | classes | `src/modules/transcription/` | yes |
| Verdict on an error of the engine | class | `src/modules/transcription/engine-outcomes.ts:31` (injectable) | yes |
| Alerts of the engine | class | `src/modules/transcription/engine-alerts.ts:16` | yes |
| Why a job was skipped | class | `src/modules/transcription/skip-reasons.ts:5`, `request-ended.error.ts:4`, types in `src/types/transcription/skip-reason.types.d.ts` | yes |
| Client of the engine | class | `src/modules/engine/engine.client.ts` | yes |
| Outbox and publisher | classes | `src/modules/events/event-outbox.ts:20`, `event-publisher.service.ts:15` | yes |
| Signatures and sealed fields | classes | `src/modules/events/security/` | yes |
| Job queue | class | `src/modules/queue/process-queue.service.ts:25` | yes |
| Worker and retention | classes | `src/modules/worker/service.worker.ts:56`, `runners/retention.runner.ts:20` | yes |
| Credentials and scopes | classes | `src/modules/auth/` | yes |
| Configuration per process | schemas | `src/config/schemas/` | yes |
| Speech engine | package | `engine/speech_engine/` | yes |
| Catalogue of models | modules | `engine/speech_engine/library.py`, `catalogue.py` | yes |
| HTTP API contract | file | `docs/api/openapi.yaml` | yes |
| Messages contract | file | `docs/api/asyncapi.yaml` | yes |
