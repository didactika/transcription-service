---
id: UC-003
name: transcribeMedium
title: Transcribe a medium
status: draft
origin: code
sourceOfTruth: code
---

# UC-003 Transcribe a medium — implementation

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | [Requirements](../../../requirements/use-cases/transcribeMedium/README.md) | [Analysis](../../../analysis/use-cases/transcribeMedium/README.md) | [Design](../../../design/use-cases/transcribeMedium/README.md) | **Implementation** | [Tests](../../../implementation/use-cases/transcribeMedium/README.md#tests) |

Design: [README](../../../design/use-cases/transcribeMedium/README.md)

## Code

| Element | Kind | Location | Verified |
| --- | --- | --- | --- |
| `ServiceWorker` | worker | `src/modules/worker/service.worker.ts:64` | yes |
| `ServiceWorker.planCondition` | worker | `src/modules/worker/service.worker.ts:243` | yes |
| `ServiceWorker.windowCondition` | worker | `src/modules/worker/service.worker.ts:291` | yes |
| `EngineScheduling` | scheduling | `src/modules/engine/engine-scheduling.ts:26` | yes |
| `PlanRunner.run` | runner | `src/modules/transcription/plan.runner.ts:48` | yes |
| `PlanRunner.commit` | runner | `src/modules/transcription/plan.runner.ts:123` | yes |
| `MediaRequests.ask`, `renew` | media | `src/modules/transcription/media-requests.ts:64`, `src/modules/transcription/media-requests.ts:79` | yes |
| `WindowPlanner.plan` | domain | `src/modules/planning/window-planner.ts:18` | yes |
| `WindowRunner.run` | runner | `src/modules/transcription/window.runner.ts:52` | yes |
| `WindowRunner.prepareAgain` | runner | `src/modules/transcription/window.runner.ts:212` | yes |
| `EngineOutcomes.judge` | domain | `src/modules/transcription/engine-outcomes.ts:48` | yes |
| `EngineAlerts.raise` | alerts | `src/modules/transcription/engine-alerts.ts:30` | yes |
| `RequestLedger.startPreparing` | ledger | `src/modules/requests/request-ledger.ts:385` | yes |
| `RequestLedger.prepared` | ledger | `src/modules/requests/request-ledger.ts:421` | yes |
| `RequestLedger.windowStarted` | ledger | `src/modules/requests/request-ledger.ts:479` | yes |
| `RequestLedger.windowStopped` | ledger | `src/modules/requests/request-ledger.ts:507` | yes |
| `RequestLedger.windowDone` (keeps `review`) | ledger | `src/modules/requests/request-ledger.ts:523` | yes |
| `RequestLedger.fail` | ledger | `src/modules/requests/request-ledger.ts:596` | yes |
| `FailureSides` | domain | `src/modules/requests/failure-sides.ts:35` | yes |
| `AssemblyRunner.run` (gathers `review`) | runner | `src/modules/transcription/assembly.runner.ts:56` | yes |
| `SegmentBuilder.build` | domain | `src/modules/assembly/segment-builder.ts:28` | yes |
| `TranscriptParts.split` | domain | `src/modules/assembly/transcript-parts.ts:52` | yes |
| `MediaReleaseRunner.run` | runner | `src/modules/transcription/media-release.runner.ts:24` | yes |
| `EngineClient.prepare`, `transcribe`, `release` | client | `src/modules/engine/engine.client.ts:128`, `src/modules/engine/engine.client.ts:150`, `src/modules/engine/engine.client.ts:177` | yes |
| `SpeechEngine.prepare` | engine | `engine/speech_engine/engine.py:74` | yes |
| `SpeechEngine.transcribe` | engine | `engine/speech_engine/engine.py:138` | yes |
| `SpeechEngine._without_loops` | engine | `engine/speech_engine/engine.py:215` | yes |
| `find_loops` | engine | `engine/speech_engine/loops.py:37` | yes |
| `without` | engine | `engine/speech_engine/loops.py:62` | yes |
| `split_point` | engine | `engine/speech_engine/loops.py:77` | yes |
| `_loop_repeats` (`ENGINE_LOOP_REPEATS`) | engine | `engine/speech_engine/config.py:128` | yes |
| `Counters` (loops found, recovered, cut) | engine | `engine/speech_engine/engine.py:22` | yes |
| Media reading and address check | engine | `engine/speech_engine/media.py:74`, `engine/speech_engine/media.py:294` | yes |
| Regions and their languages | engine | `engine/speech_engine/regions.py:91`, `engine/speech_engine/regions.py:117`, `engine/speech_engine/vad.py` | yes |
| Catalogue of models (`select`) | engine | `engine/speech_engine/catalogue.py:127`, `engine/speech_engine/library.py` | yes |
| Adapters of the models | engine | `engine/speech_engine/models/` | yes |
| Slots, threads and batches | engine | `engine/speech_engine/capacity.py:131`, `engine/speech_engine/admission.py:26` | yes |
| HTTP interface of the engine | engine | `engine/speech_engine/server.py:39` | yes |
| Migration `transcript_review` | database | `src/database/prisma/migrations/20261216233000_transcript_review/migration.sql:2` | yes |

## Tests

| Test | Covers | Location |
| --- | --- | --- |
| transcribes a medium window by window and publishes the result with its fingerprint | S1 | `tests/integration/transcriptions.spec.ts:62` |
| tells at every step what the request is doing and what it waits for | S2 | `tests/integration/request-lifecycle.spec.ts:59` |
| a medium with two languages is mapped region by region | S3, RN-003 | `engine/tests/test_server.py:65` |
| keeps every segment in one language and lists the languages of a multilingual medium | S3, RN-004 | `tests/integration/transcriptions.spec.ts:119` |
| never mixes two languages in a segment and marks the ones not in the main language | S3, RN-004 | `tests/unit/domain.spec.ts:45` |
| regions are transcribed each with its language and times from the start | step 9 | `engine/tests/test_server.py:102` |
| cuts between regions into windows of about the target length | S4, step 5 | `tests/unit/domain.spec.ts:12` |
| cuts at sentence ends and keeps segments within the limits | step 12 | `tests/unit/domain.spec.ts:36` |
| a piece without loops is decoded once | S5, step 10 | `engine/tests/test_loops.py:122` |
| asks for the medium of an order only when its turn comes, and transcribes once it is given | S6, A1 | `tests/integration/transcriptions.spec.ts:271` |
| a single expected language is taken without identifying | S7, A2 | `engine/tests/test_server.py:76` |
| completes a medium without speech with no segments | S8, A3, RN-005 | `tests/integration/transcriptions.spec.ts:200` |
| plans nothing for a medium without speech | S8, A3 | `tests/unit/domain.spec.ts:28` |
| leaves out a secondary language without a model, and fails a medium none of whose languages has one | S9, A4, E2 | `tests/integration/transcriptions.spec.ts:140` |
| leaves out regions whose language no model covers, and regions without language | S9, A4 | `tests/unit/domain.spec.ts:21` |
| waits without spending an attempt while the engine is full, and prepares the medium again when the engine lost it | S10, A5, A8, RN-006 | `tests/integration/transcriptions.spec.ts:228` |
| a full engine refuses at once with 429 | S10, A5 | `engine/tests/test_server.py:135` |
| reads a lost medium again once for all the windows of its request | S11, A8 | `tests/integration/transcriptions.spec.ts:458` |
| only waits for an engine that is not there, however long it lasts, and leaves no row of the call | S12, A6 | `tests/unit/engine-outage.spec.ts:75` |
| waits without spending attempts nor writing failed calls while the engine restarts | S12, A6 | `tests/integration/transcriptions.spec.ts:504` |
| waits while the engine is not there, keeping when this job first found it away, and alerts past the grace | S12, A6 | `tests/unit/requests.spec.ts:136` |
| waits for an operator, without failing the request nor spending attempts, while the engine refuses the token | S13, A7 | `tests/integration/request-lifecycle.spec.ts:124` |
| asks for a new address when the engine lost the medium of a window and the address expired | S14, A9 | `tests/integration/transcriptions.spec.ts:480` |
| a loop that does not come back once the piece is split is recovered | S15, A10, RN-021 | `engine/tests/test_loops.py:103` |
| a loop that comes back is left out and its stretch is given for review | S16, A11, RN-021 | `engine/tests/test_loops.py:113` |
| keeps the stretches the engine left out for review and gives them in the result and in the event | S16, A11, RN-022 | `tests/integration/transcriptions.spec.ts:159` |
| a word repeated twenty times is a loop | S17, RN-020 | `engine/tests/test_loops.py:24` |
| a word said eight times in real speech is not a loop | S17, RN-020, RNF-010 | `engine/tests/test_loops.py:30` |
| a short phrase repeated is a loop | S17, RN-020 | `engine/tests/test_loops.py:35` |
| case, accents and punctuation do not hide a loop | S17, RN-020 | `engine/tests/test_loops.py:42` |
| a group longer than four words or too few repetitions is no loop | S17, A12 | `engine/tests/test_loops.py:49` |
| the threshold is read from the environment | S17, A12 | `engine/tests/test_loops.py:134` |
| gives an empty review when nothing was left out, also from an engine that does not report it | S18, A13 | `tests/integration/transcriptions.spec.ts:185` |
| the metrics count repetition loops found, recovered and cut | S19 | `engine/tests/test_server.py:266` |
| fails at once when the address no longer gives access, and retries when the medium cannot be reached for now | S20, A14, E1 | `tests/integration/transcriptions.spec.ts:215` |
| tries again when the engine failed or the medium cannot be reached for now | A14 | `tests/unit/requests.spec.ts:110` |
| gives up on a call that keeps answering past its deadline, and keeps its row retrying | S21, A14 | `tests/unit/engine-outage.spec.ts:101` |
| ends the request when the medium is not acceptable | E1 | `tests/unit/requests.spec.ts:120` |
| ends the request at once, with engine_rejected, when the engine refuses the call as not valid | S22, E3 | `tests/unit/requests.spec.ts:125` |
| rejects for what only the requester can change, and fails for what the service could not do | RN-018 | `tests/unit/requests.spec.ts:195` |
| fails the request and publishes notification_generated when one of its jobs ends in FAILED | S23, E4, RN-012 | `tests/integration/worker.spec.ts:61` |
| fails a process that keeps waiting past the ceiling instead of waiting for ever | S24, E5 | `tests/unit/worker-limits.spec.ts:74` |
| fails once, as a fault of the service, a result that does not fit in the events | S25, E6 | `tests/integration/request-lifecycle.spec.ts:137` |
| lets queued requests into the pipeline, from the API and from orders, one per claim, while the prepared reserve and the pipeline have room | S26, RN-019 | `tests/integration/transcriptions.spec.ts:297` |
| shares four slots between two requests two and two | S27, step 7 | `tests/integration/window-scheduling.spec.ts:93` |
| releases a medium prepared for a request canceled meanwhile, also when none of its languages has a model | S28, A15 | `tests/integration/request-lifecycle.spec.ts:91` |
| every other model gets whisper tiny to identify languages | RN-016 | `engine/tests/test_catalogue.py:29` |
| cohere and whisper tiny identify languages themselves | RN-016 | `engine/tests/test_catalogue.py:21` |
| a request without languages chooses among the candidates of the engine | S31, A2 | `engine/tests/test_server.py:85` |
| a single candidate is taken without identifying | S31, A2 | `engine/tests/test_server.py:95` |
| the candidates are those set or every language the engine can tell apart | S31, RN-016 | `engine/tests/test_catalogue.py:55` |
| the candidates come from the environment without repetitions | S31, RN-016 | `engine/tests/test_catalogue.py:63` |
| a caller that goes away frees its download and is counted as abandoned | A15 | `engine/tests/test_server.py:245` |
| a reading may take only time in proportion to the length of the medium | A14 | `engine/tests/test_media.py:167` |
| fails an order the model cannot write or cut with `option_unsupported` | E7 | `tests/integration/transcript-options.spec.ts:142`, `tests/integration/transcript-options.spec.ts:163` |
