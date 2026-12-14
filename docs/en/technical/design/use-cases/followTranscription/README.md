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
| `RequestViews` | view | `src/modules/requests/request.views.ts` |

## Sequence

![Sequence](./sequence.svg)

## Contracts

| Operation | Input | Output | Errors |
| --- | --- | --- | --- |
| `GET /v1/transcriptions/{uuid}` | uuid | `200` the request | `401`, `403`, `404` |
| `GET /v1/transcriptions` | `status`, `reference`, `page`, `limit`, `cursor` | `200` HAL: `data`, `pagination`, `_links` | `400`, `401`, `403` |

## Data touched

| Table or entity | Operation |
| --- | --- |
| `transcription.request` | read |
