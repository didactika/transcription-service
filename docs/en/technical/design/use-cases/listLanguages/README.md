---
id: UC-007
name: listLanguages
title: List the languages
status: draft
origin: code
sourceOfTruth: code
---

# UC-007 List the languages — design realization

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | [Requirements](../../../requirements/use-cases/listLanguages/README.md) | [Analysis](../../../analysis/use-cases/listLanguages/README.md) | **Design** | [Implementation](../../../implementation/use-cases/listLanguages/README.md) | [Tests](../../../implementation/use-cases/listLanguages/README.md#tests) |

Analysis: [README](../../../analysis/use-cases/listLanguages/README.md)

## Elements

| Design element | Kind | Code target |
| --- | --- | --- |
| `EngineInfoController.languages` | HTTP route | `src/modules/requests/engine-info.controller.ts` |
| `EngineClient.capacity` | client | `src/modules/engine/engine.client.ts` |

## Sequence

![Sequence](./sequence.svg)

## Contracts

| Operation | Input | Output | Errors |
| --- | --- | --- | --- |
| `GET /v1/languages` |  | `200` `items` with `code` and `model` | `401`, `403`, `503 engine_unavailable` |

## Data touched

| Table or entity | Operation |
| --- | --- |
| `operations.webservice_log` | insert the call to the engine |
