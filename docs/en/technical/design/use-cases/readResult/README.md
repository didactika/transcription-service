---
id: UC-005
name: readResult
title: Read a result
status: draft
origin: code
sourceOfTruth: code
---

# UC-005 Read a result — design realization

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | [Requirements](../../../requirements/use-cases/readResult/README.md) | [Analysis](../../../analysis/use-cases/readResult/README.md) | **Design** | [Implementation](../../../implementation/use-cases/readResult/README.md) | [Tests](../../../implementation/use-cases/readResult/README.md#tests) |

Analysis: [README](../../../analysis/use-cases/readResult/README.md)

## Elements

| Design element | Kind | Code target |
| --- | --- | --- |
| `TranscriptionsController.result` | HTTP route | `src/modules/requests/transcriptions.controller.ts` |
| `ResultQuerySchema` | schema | `src/modules/requests/request.schemas.ts` |
| `RequestsService.result`, `visible` | service | `src/modules/requests/requests.service.ts` |
| `RequestViews.result` | view | `src/modules/requests/request.views.ts` |
| `SubtitleFormats`, `TranscriptParts.canonical` | formats | `src/modules/assembly/subtitle-formats.ts`, `transcript-parts.ts` |

## Sequence

![Sequence](./sequence.svg)

## Contracts

| Operation | Input | Output | Errors |
| --- | --- | --- | --- |
| `GET /v1/transcriptions/{uuid}/result` | `format` (`json`, `vtt`, `srt`, `text`), `words` (`true`, `false`) | `200` the result; in JSON `request`, `transcript` (`language`, `languages`, `duration_seconds`, `segment_count`, `sha256`, `bytes`, `review`, `segments`, `words` with `words=true`), `metrics` (`compute_ms`, `models`), `expires_at` | `400`, `401`, `403`, `404 not_found`, `409 result_not_ready`, `410 result_expired`, `429` |

## Data touched

| Table or entity | Operation |
| --- | --- |
| `transcription.request` | read |
| `transcription.transcript` | read, `review` included |
