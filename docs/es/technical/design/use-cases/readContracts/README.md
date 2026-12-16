---
id: UC-010
name: readContracts
title: Leer los contratos
status: draft
origin: code
sourceOfTruth: code
---

# UC-010 Leer los contratos — realización de diseño

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | [Requisitos](../../../requirements/use-cases/readContracts/README.md) | [Análisis](../../../analysis/use-cases/readContracts/README.md) | **Diseño** | [Implementación](../../../implementation/use-cases/readContracts/README.md) | [Pruebas](../../../implementation/use-cases/readContracts/README.md#pruebas) |

Análisis: [README](../../../analysis/use-cases/readContracts/README.md)

## Elementos

| Elemento de diseño | Tipo | Destino en el código |
| --- | --- | --- |
| `ContractsController` | ruta HTTP | `src/modules/contracts/contracts.controller.ts` |
| `ContractDocuments.document`, `yaml` | documentos | `src/modules/contracts/contract-documents.ts` |

## Secuencia

![Secuencia](./sequence.svg)

## Contratos

| Operación | Entrada | Salida | Errores |
| --- | --- | --- | --- |
| `GET /v1/openapi.json`, `GET /v1/openapi.yaml` |  | `200` el documento OpenAPI con `servers` igual a `PUBLIC_BASE_URL` | `401`, `403`, `404 not_found`, `429` |
| `GET /v1/asyncapi.json`, `GET /v1/asyncapi.yaml` |  | `200` el documento AsyncAPI tal como se guarda | `401`, `403`, `404 not_found`, `429` |

## Datos que toca

| Tabla o entidad | Operación |
| --- | --- |
| Ficheros de `CONTRACTS_DIR` | lee |
