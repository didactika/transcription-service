---
id: UC-010
name: readContracts
title: Leer los contratos
status: draft
origin: code
sourceOfTruth: code
---

# UC-010 Leer los contratos — implementación

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | [Requisitos](../../../requirements/use-cases/readContracts/README.md) | [Análisis](../../../analysis/use-cases/readContracts/README.md) | [Diseño](../../../design/use-cases/readContracts/README.md) | **Implementación** | [Pruebas](../../../implementation/use-cases/readContracts/README.md#pruebas) |

Diseño: [README](../../../design/use-cases/readContracts/README.md)

## Código

| Elemento | Tipo | Ubicación | Verificado |
| --- | --- | --- | --- |
| `ContractsController` | controlador | `src/modules/contracts/contracts.controller.ts:12` | sí |
| `ContractDocuments.document` | documentos | `src/modules/contracts/contract-documents.ts:36` | sí |
| `ContractDocuments.yaml` | documentos | `src/modules/contracts/contract-documents.ts:55` | sí |

## Pruebas

| Prueba | Cubre | Ubicación |
| --- | --- | --- |
| serves the OpenAPI document kept in the repository, with this deployment as its server | S1, flujo principal, A1 | `tests/integration/contracts.spec.ts:25` |
| serves the AsyncAPI document kept in the repository | S2, A2 | `tests/integration/contracts.spec.ts:42` |
| asks for a credential that may read | S3, E1 | `tests/integration/contracts.spec.ts:53` |
| answers 404 when the deployment does not carry the documents | S4, E2 | `tests/integration/contracts.spec.ts:60` |
