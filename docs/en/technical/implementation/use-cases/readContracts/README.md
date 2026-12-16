---
id: UC-010
name: readContracts
title: Read the contracts
status: draft
origin: code
sourceOfTruth: code
---

# UC-010 Read the contracts — implementation

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | [Requirements](../../../requirements/use-cases/readContracts/README.md) | [Analysis](../../../analysis/use-cases/readContracts/README.md) | [Design](../../../design/use-cases/readContracts/README.md) | **Implementation** | [Tests](../../../implementation/use-cases/readContracts/README.md#tests) |

Design: [README](../../../design/use-cases/readContracts/README.md)

## Code

| Element | Kind | Location | Verified |
| --- | --- | --- | --- |
| `ContractsController` | controller | `src/modules/contracts/contracts.controller.ts:12` | yes |
| `ContractDocuments.document` | documents | `src/modules/contracts/contract-documents.ts:36` | yes |
| `ContractDocuments.yaml` | documents | `src/modules/contracts/contract-documents.ts:55` | yes |

## Tests

| Test | Covers | Location |
| --- | --- | --- |
| serves the OpenAPI document kept in the repository, with this deployment as its server | S1, main flow, A1 | `tests/integration/contracts.spec.ts:25` |
| serves the AsyncAPI document kept in the repository | S2, A2 | `tests/integration/contracts.spec.ts:42` |
| asks for a credential that may read | S3, E1 | `tests/integration/contracts.spec.ts:53` |
| answers 404 when the deployment does not carry the documents | S4, E2 | `tests/integration/contracts.spec.ts:60` |
