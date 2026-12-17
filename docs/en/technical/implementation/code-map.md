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
| Window | table | `src/database/prisma/schemas/transcription.prisma` (`media_window`, with `review`) | yes |
| Transcript | table | `src/database/prisma/schemas/transcription.prisma` (`transcript`, with `review`) | yes |
| Review stretch | type | `src/types/transcription/transcription.types.d.ts` (`ReviewRange`, `ReviewReason`) | yes |
| Tombstone of a request | table | `src/database/prisma/schemas/transcription.prisma` (`request_tombstone`) | yes |
| Job | table | `src/database/prisma/schemas/operations.prisma` (`process_queue`) | yes |
| Message | tables | `src/database/prisma/schemas/resilientmq.prisma` | yes |
| Request status changes | class | `src/modules/requests/request-ledger.ts:56` | yes |
| Sides of a failure | class | `src/modules/requests/failure-sides.ts:35`, types in `src/types/requests/failure.types.d.ts` | yes |
| Stage, wait and history reasons | types | `src/types/requests/request-progress.types.d.ts` | yes |
| Request intake and reading | class | `src/modules/requests/requests.service.ts:34` | yes |
| Views of the API | class | `src/modules/requests/request.views.ts:9` | yes |
| Address check | class | `src/modules/requests/media-address.ts:12` | yes |
| Options of a transcript (`transcript_mode`, `region_max_seconds`) | classes | `src/modules/requests/request.schemas.ts:46`, `src/modules/requests/options-check.ts:22`, `src/modules/engine/engine-call-options.ts:5`, `src/modules/engine/engine.client.ts:168`; in the engine `engine/speech_engine/catalogue.py:332`, `engine/speech_engine/catalogue.py:348` and the declarations of `engine/speech_engine/library.py` | yes |
| HTTP API | controllers | `src/modules/requests/transcriptions.controller.ts:21`, `src/modules/requests/engine-info.controller.ts:12`, `src/modules/operations/operations.controller.ts:10`, `src/modules/contracts/contracts.controller.ts:12` | yes |
| Orders | classes | `src/modules/orders/order-subscriber.service.ts:28`, `src/modules/orders/order-intake.ts:26` | yes |
| Orders applied by the worker | classes | `src/modules/requests/order-intake.runner.ts:33`, `src/modules/requests/order-intake-failures.ts:15` | yes |
| Medium asked for, asked again, swept | class | `src/modules/transcription/media-requests.ts:24` | yes |
| Savepoints | function | `src/database/savepoint.ts:16` | yes |
| Windows | class | `src/modules/planning/window-planner.ts:9` | yes |
| Segments, formats, parts | classes | `src/modules/assembly/segment-builder.ts:19`, `src/modules/assembly/subtitle-formats.ts:6`, `src/modules/assembly/transcript-parts.ts:15` | yes |
| Runners of a request | classes | `src/modules/transcription/plan.runner.ts:28`, `src/modules/transcription/window.runner.ts:34`, `src/modules/transcription/assembly.runner.ts:28`, `src/modules/transcription/media-release.runner.ts:15` | yes |
| Verdict on an error of the engine | class | `src/modules/transcription/engine-outcomes.ts:31` (injectable) | yes |
| Alerts of the engine | class | `src/modules/transcription/engine-alerts.ts:16` | yes |
| Why a job was skipped | class | `src/modules/transcription/skip-reasons.ts:5`, `src/modules/transcription/request-ended.error.ts:4`, types in `src/types/transcription/skip-reason.types.d.ts` | yes |
| Client of the engine | class | `src/modules/engine/engine.client.ts:67` | yes |
| Sharing of the slots | class | `src/modules/engine/engine-scheduling.ts:26` | yes |
| Outbox and publisher | classes | `src/modules/events/event-outbox.ts:20`, `src/modules/events/event-publisher.service.ts:15` | yes |
| Signatures and sealed fields | classes | `src/modules/events/security/` | yes |
| Job queue | class | `src/modules/queue/process-queue.service.ts:25` | yes |
| Worker and retention | classes | `src/modules/worker/service.worker.ts:64`, `src/modules/worker/runners/retention.runner.ts:20` | yes |
| Contracts served | class | `src/modules/contracts/contract-documents.ts:17` | yes |
| Credentials and scopes | classes | `src/modules/auth/` | yes |
| Configuration per process | schemas | `src/config/schemas/` | yes |
| Speech engine | class | `engine/speech_engine/engine.py:50` | yes |
| Repetition loops | module | `engine/speech_engine/loops.py:37` (`find_loops`), `engine/speech_engine/engine.py:213` (`_without_loops`), `engine/speech_engine/config.py:126` (`ENGINE_LOOP_REPEATS`) | yes |
| Catalogue of models | modules | `engine/speech_engine/library.py`, `engine/speech_engine/catalogue.py:127` (`select`) | yes |
| Interface of the engine | module | `engine/speech_engine/server.py:39` | yes |
| HTTP API contract | file | `docs/api/openapi.yaml` | yes |
| Messages contract | file | `docs/api/asyncapi.yaml` | yes |
