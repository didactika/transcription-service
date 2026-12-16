---
id: UC-001
name: requestTranscription
title: Pedir una transcripción
status: draft
origin: code
sourceOfTruth: code
---

# UC-001 Pedir una transcripción — implementación

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | [Requisitos](../../../requirements/use-cases/requestTranscription/README.md) | [Análisis](../../../analysis/use-cases/requestTranscription/README.md) | [Diseño](../../../design/use-cases/requestTranscription/README.md) | **Implementación** | [Pruebas](../../../implementation/use-cases/requestTranscription/README.md#pruebas) |

Diseño: [README](../../../design/use-cases/requestTranscription/README.md)

## Código

| Elemento | Tipo | Ubicación | Verificado |
| --- | --- | --- | --- |
| `TranscriptionsController.create` | controlador | `src/modules/requests/transcriptions.controller.ts:37` | sí |
| `RequestsService.submit` | servicio | `src/modules/requests/requests.service.ts:58` | sí |
| `RequestsService.store` | servicio | `src/modules/requests/requests.service.ts:259` | sí |
| `TranscriptionBodySchema` | esquema | `src/modules/requests/request.schemas.ts:41` | sí |
| `MediaAddress` | validación | `src/modules/requests/media-address.ts` | sí |
| `AddressGuard` | validación | `src/shared/utils/address-guard.ts` | sí |

## Pruebas

| Prueba | Cubre | Ubicación |
| --- | --- | --- |
| transcribes a medium window by window and publishes the result with its fingerprint | flujo principal | `tests/integration/transcriptions.spec.ts:61` |
| creates no new work for a repeated request.uuid, and refuses one used by another requester | RN-001, A2, A3 | `tests/integration/transcriptions.spec.ts:538` |
| keeps a tombstone of a request past its retention, so that its request.uuid transcribes nothing again | RN-001, A4 | `tests/integration/request-lifecycle.spec.ts:153` |
| refuses addresses it may not read, and bodies that do not follow the schema | RN-002, A1 | `tests/integration/transcriptions.spec.ts:551` |
| takes HTTPS addresses of the allowed hosts | RN-002 | `tests/unit/requests.spec.ts:16` |
| fills the defaults of a request and of its options | flujo principal | `tests/unit/requests.spec.ts:43` |
