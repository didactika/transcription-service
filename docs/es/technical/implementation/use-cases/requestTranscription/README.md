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
| `TranscriptionsController.create` | controlador | `src/modules/requests/transcriptions.controller.ts:40` | sí |
| `AuthGuard.canActivate` | seguridad | `src/modules/auth/auth.guard.ts:42` | sí |
| `RequestLimiter` | seguridad | `src/modules/auth/request-limiter.ts:17` | sí |
| `TranscriptionBodySchema` | esquema | `src/modules/requests/request.schemas.ts:72` | sí |
| `RequestsService.submit` | servicio | `src/modules/requests/requests.service.ts:59` | sí |
| `RequestsService.store` | servicio | `src/modules/requests/requests.service.ts:264` | sí |
| `RequestsService.repeated` | servicio | `src/modules/requests/requests.service.ts:287` | sí |
| `MediaAddress.check` | validación | `src/modules/requests/media-address.ts:21` | sí |
| `OptionsCheck.verify` | validación | `src/modules/requests/options-check.ts:22` | sí |
| `EngineClient.checkOptions` | cliente | `src/modules/engine/engine.client.ts:168` | sí |
| `RequestLedger.open` | registro | `src/modules/requests/request-ledger.ts:91` | sí |
| `QueuePriority.plan` | orden de la cola | `src/modules/requests/queue-priority.ts:37` | sí |
| `AuditService.record` | auditoría | `src/modules/audit/audit.service.ts:32` | sí |

## Pruebas

| Prueba | Cubre | Ubicación |
| --- | --- | --- |
| transcribes a medium window by window and publishes the result with its fingerprint | S1, flujo principal | `tests/integration/transcriptions.spec.ts:62` |
| creates no new work for a repeated request.uuid, and refuses one used by another requester | S2, A1, E7, RN-001 | `tests/integration/transcriptions.spec.ts:581` |
| creates one request when the same request.uuid is asked for at once, and answers the others as repeated or taken | S3, A2 | `tests/integration/api-edges.spec.ts:94` |
| keeps a tombstone of a request past its retention, so that its request.uuid transcribes nothing again | S4, E8 | `tests/integration/request-lifecycle.spec.ts:154` |
| refuses addresses it may not read, and bodies that do not follow the schema | S5, E5, E6, RN-002 | `tests/integration/transcriptions.spec.ts:594` |
| answers a body too large with 413 and one that is not JSON with 415, as problems the contract lists | S6, E4 | `tests/integration/api-edges.spec.ts:79` |
| counts each identity apart, also when several call from one address | S7, E3 | `tests/integration/rate-limits.spec.ts:36` |
| counts the failed authentications of an address, and then refuses it before checking any credential | S7, E1, E3 | `tests/integration/rate-limits.spec.ts:41` |
| lets transcriptions:read_all read the transcriptions of others, never cancel them nor take their request.uuid | S8, E7 | `tests/integration/api-edges.spec.ts:117` |
| fills the defaults of a request and of its options | S9, paso 2 | `tests/unit/requests.spec.ts:45` |
| lower-cases language codes and refuses what is not one | S9, E5 | `tests/unit/requests.spec.ts:53` |
| takes HTTPS addresses of the allowed hosts | RN-002 | `tests/unit/requests.spec.ts:18` |
| lets HTTP and private addresses through only when private networks are allowed | RN-002 | `tests/unit/requests.spec.ts:39` |
| puts every request asked for through the API before every order of the bus, and orders each group by priority | paso 5, RN-019 | `tests/unit/queue-priority.spec.ts:5` |
| acepta la solicitud cuando el motor no puede comprobarla, y el motor la rechaza antes de leer el medio | A3 | `tests/integration/transcript-options.spec.ts:125` |
| rechaza una región más larga de la que admite el modelo y una transcripción limpia de un modelo sin ella | E9 | `tests/integration/transcript-options.spec.ts:97`, `tests/integration/transcript-options.spec.ts:106` |
| Sin prueba automática de una credencial sin `transcriptions:write` | E2 | — |
