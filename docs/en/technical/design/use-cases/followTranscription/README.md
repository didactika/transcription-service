---
id: UC-004
name: followTranscription
title: Follow transcriptions
status: draft
origin: code
sourceOfTruth: code
---

# UC-004 Follow transcriptions — design realization

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | [Requirements](../../../requirements/use-cases/followTranscription/README.md) | [Analysis](../../../analysis/use-cases/followTranscription/README.md) | **Design** | [Implementation](../../../implementation/use-cases/followTranscription/README.md) | [Tests](../../../implementation/use-cases/followTranscription/README.md#tests) |

Analysis: [README](../../../analysis/use-cases/followTranscription/README.md)

## Elements

| Design element | Kind | Code target |
| --- | --- | --- |
| `TranscriptionsController.get`, `list` | HTTP route | `src/modules/requests/transcriptions.controller.ts` |
| `RequestsService.get`, `list`, `visible` | service | `src/modules/requests/requests.service.ts` |
| `TranscriptionListQuerySchema`, `TranscriptionCursorSchema`, `PageQuerySchema` | schema | `src/modules/requests/request.schemas.ts`, `src/shared/http/page-query.schema.ts` |
| `CursorUtils`, `HalPages` | pagination | `src/shared/utils/cursor.utils.ts`, `src/shared/http/hal-pages.ts` |
| `RequestViews.transcription` | view | `src/modules/requests/request.views.ts` |

## Sequence

![Sequence](./sequence.svg)

## Contracts

| Operation | Input | Output | Errors |
| --- | --- | --- | --- |
| `GET /v1/transcriptions/{uuid}` | uuid | `200` the request: `status`, `stage`, `waiting_for`, `media`, `options`, `languages`, `windows`, `failure`, `history`, times | `400`, `401`, `403`, `404 not_found`, `429` |
| `GET /v1/transcriptions` | `status`, `reference`, `page`, `limit` (1 to 200, 50 by default), `cursor` | `200` HAL: `data`, `pagination`, `_links` | `400 invalid_request` (query, both `page` and `cursor`, foreign cursor), `401`, `403`, `429` |

## Data touched

| Table or entity | Operation |
| --- | --- |
| `transcription.request` | read |
