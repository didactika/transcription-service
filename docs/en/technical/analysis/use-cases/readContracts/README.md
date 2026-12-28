---
id: UC-010
name: readContracts
title: Read the contracts
status: draft
origin: code
sourceOfTruth: code
---

# UC-010 Read the contracts — analysis realization

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | [Requirements](../../../requirements/use-cases/readContracts/README.md) | **Analysis** | [Design](../../../design/use-cases/readContracts/README.md) | [Implementation](../../../implementation/use-cases/readContracts/README.md) | [Tests](../../../implementation/use-cases/readContracts/README.md#tests) |

Requirements: [README](../../../requirements/use-cases/readContracts/README.md)

## Participating classes

| Class | Stereotype | Responsibility |
| --- | --- | --- |
| Requester | actor | Asks for a contract. |
| Contracts API | boundary | Checks the credential and the scope; answers the document in JSON or YAML. |
| ReadContractsController | control | Reads the documents of `CONTRACTS_DIR` and names the deployment as the server of the OpenAPI document. |
| Message | entity | The orders and events the AsyncAPI document describes. |

## Collaboration

![Collaboration](./collaboration.svg)

## Paths

| Path of the specification | Messages |
| --- | --- |
| Main flow | 1, 2, 3 |
| A1, A2 | 3 |
| E1 | 2 refuses |
| E2 | 3 finds no file; `404` |

## Notes

The documents are the ones kept in the repository and copied into the image; nothing is generated at run time but the `servers` of the OpenAPI document.
