---
id: UC-001
name: requestTranscription
title: Ask for a transcription
status: draft
origin: code
sourceOfTruth: code
---

# UC-001 Ask for a transcription — implementation

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | [Requirements](../../../requirements/use-cases/requestTranscription/README.md) | [Analysis](../../../analysis/use-cases/requestTranscription/README.md) | [Design](../../../design/use-cases/requestTranscription/README.md) | **Implementation** | [Tests](../../../implementation/use-cases/requestTranscription/README.md#tests) |

Design: [README](../../../design/use-cases/requestTranscription/README.md)

## Code

| Element | Kind | Location | Verified |
| --- | --- | --- | --- |
| `TranscriptionsController.create` | controller | `src/modules/requests/transcriptions.controller.ts:37` | yes |
| `RequestsService.submit` | service | `src/modules/requests/requests.service.ts:58` | yes |
| `RequestsService.store` | service | `src/modules/requests/requests.service.ts:259` | yes |
| `TranscriptionBodySchema` | schema | `src/modules/requests/request.schemas.ts:41` | yes |
| `MediaAddress` | validation | `src/modules/requests/media-address.ts` | yes |
| `AddressGuard` | validation | `src/shared/utils/address-guard.ts` | yes |

## Tests

| Test | Covers | Location |
| --- | --- | --- |
| transcribes a medium window by window and publishes the result with its fingerprint | main flow | `tests/integration/transcriptions.spec.ts:61` |
| creates no new work for a repeated request.uuid, and refuses one used by another requester | RN-001, A2, A3 | `tests/integration/transcriptions.spec.ts:538` |
| keeps a tombstone of a request past its retention, so that its request.uuid transcribes nothing again | RN-001, A4 | `tests/integration/request-lifecycle.spec.ts:153` |
| refuses addresses it may not read, and bodies that do not follow the schema | RN-002, A1 | `tests/integration/transcriptions.spec.ts:551` |
| takes HTTPS addresses of the allowed hosts | RN-002 | `tests/unit/requests.spec.ts:16` |
| fills the defaults of a request and of its options | main flow | `tests/unit/requests.spec.ts:43` |
