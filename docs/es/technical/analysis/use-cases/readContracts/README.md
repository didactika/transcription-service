---
id: UC-010
name: readContracts
title: Leer los contratos
status: draft
origin: code
sourceOfTruth: code
---

# UC-010 Leer los contratos — realización de análisis

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | [Requisitos](../../../requirements/use-cases/readContracts/README.md) | **Análisis** | [Diseño](../../../design/use-cases/readContracts/README.md) | [Implementación](../../../implementation/use-cases/readContracts/README.md) | [Pruebas](../../../implementation/use-cases/readContracts/README.md#pruebas) |

Requisitos: [README](../../../requirements/use-cases/readContracts/README.md)

## Clases participantes

| Clase | Estereotipo | Responsabilidad |
| --- | --- | --- |
| Solicitante | actor | Pide un contrato. |
| API de contratos | boundary | Comprueba la credencial y el permiso; responde con el documento en JSON o YAML. |
| ReadContractsController | control | Lee los documentos de `CONTRACTS_DIR` y nombra el despliegue como servidor del documento OpenAPI. |
| Message | entity | Las órdenes y los eventos que describe el documento AsyncAPI. |

## Colaboración

![Colaboración](./collaboration.svg)

## Caminos

| Camino de la especificación | Mensajes |
| --- | --- |
| Flujo principal | 1, 2, 3 |
| A1, A2 | 3 |
| E1 | 2 rechaza |
| E2 | 3 no encuentra el fichero; `404` |

## Notas

Los documentos son los que se guardan en el repositorio y se copian en la imagen; en tiempo de ejecución no se genera nada salvo los `servers` del documento OpenAPI.
