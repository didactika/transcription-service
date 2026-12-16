---
id: UC-010
name: readContracts
title: Read the contracts
status: draft
origin: code
sourceOfTruth: code
---

# UC-010 Read the contracts — design realization

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | [Requirements](../../../requirements/use-cases/readContracts/README.md) | [Analysis](../../../analysis/use-cases/readContracts/README.md) | **Design** | [Implementation](../../../implementation/use-cases/readContracts/README.md) | [Tests](../../../implementation/use-cases/readContracts/README.md#tests) |

Analysis: [README](../../../analysis/use-cases/readContracts/README.md)

## Elements

| Design element | Kind | Code target |
| --- | --- | --- |
| `ContractsController` | HTTP route | `src/modules/contracts/contracts.controller.ts` |
| `ContractDocuments.document`, `yaml` | documents | `src/modules/contracts/contract-documents.ts` |

## Sequence

![Sequence](./sequence.svg)

## Contracts

| Operation | Input | Output | Errors |
| --- | --- | --- | --- |
| `GET /v1/openapi.json`, `GET /v1/openapi.yaml` |  | `200` the OpenAPI document with `servers` set to `PUBLIC_BASE_URL` | `401`, `403`, `404 not_found`, `429` |
| `GET /v1/asyncapi.json`, `GET /v1/asyncapi.yaml` |  | `200` the AsyncAPI document as kept | `401`, `403`, `404 not_found`, `429` |

## Data touched

| Table or entity | Operation |
| --- | --- |
| Files of `CONTRACTS_DIR` | read |
