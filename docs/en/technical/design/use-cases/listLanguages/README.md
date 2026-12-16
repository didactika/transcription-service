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
| `EngineInfoController.languages`, `read` | HTTP route | `src/modules/requests/engine-info.controller.ts` |
| `EngineClient.capacity` | client | `src/modules/engine/engine.client.ts` |
| `GET /engine/v1/capacity`, `Catalogue.shares` | engine | `engine/speech_engine/server.py`, `catalogue.py` |

## Sequence

![Sequence](./sequence.svg)

## Contracts

| Operation | Input | Output | Errors |
| --- | --- | --- | --- |
| `GET /v1/languages` |  | `200` `items`, each with `language` and `model`, in alphabetical order | `401`, `403`, `429`, `503 engine_unavailable` |
| `GET /engine/v1/capacity` |  | slots, lanes, threads, batch size, memory budget, models with their languages | `401` |

## Data touched

| Table or entity | Operation |
| --- | --- |
| none | the call to the engine for its capacity is not logged; it only refreshes the slots the client sends calls to |
