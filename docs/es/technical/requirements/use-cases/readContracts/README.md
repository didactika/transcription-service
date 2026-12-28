---
id: UC-010
name: readContracts
title: Leer los contratos
actor: Requester
package: Catalogue
status: draft
origin: code
sourceOfTruth: code
entryPoints: GET /v1/openapi.json, GET /v1/openapi.yaml, GET /v1/asyncapi.json, GET /v1/asyncapi.yaml
requirement: RF-015
includes: 
extends: 
---

# UC-010 Leer los contratos

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | **Requisitos** | [Análisis](../../../analysis/use-cases/readContracts/README.md) | [Diseño](../../../design/use-cases/readContracts/README.md) | [Implementación](../../../implementation/use-cases/readContracts/README.md) | [Pruebas](../../../implementation/use-cases/readContracts/README.md#pruebas) |

## Información del caso de uso

| Campo | Valor |
| --- | --- |
| Actor | Solicitante |
| Actores secundarios | Ninguno. |
| Paquete | Catálogo |
| Objetivo | Cargar los documentos OpenAPI y AsyncAPI que ejecuta el despliegue. |
| Tipo | Principal, de apoyo |
| Nivel | Objetivo de usuario |
| Disparador | `GET /v1/openapi.json`, `/v1/openapi.yaml`, `/v1/asyncapi.json` o `/v1/asyncapi.yaml` |
| Requisito | RF-015 |
| Entidades del dominio | Mensaje |

## Contexto

Un cliente, una pasarela o un portal de documentación carga los contratos desde el propio despliegue, para tener la seguridad de que son los que ejecuta. El documento OpenAPI nombra este despliegue como su servidor.

## Interesados e intereses

| Interesado | Interés |
| --- | --- |
| Solicitante | Los contratos de la versión con la que habla, en JSON o YAML, con la dirección del despliegue. |
| Operador | Solo ven los contratos quienes pueden leer del servicio. |

## Precondiciones

- El solicitante tiene `transcriptions:read` y está dentro de los límites de peticiones.
- La imagen lleva los documentos en `CONTRACTS_DIR`.

## Postcondiciones

- Éxito: El solicitante tiene el documento pedido, tal como se guarda en el repositorio; el documento OpenAPI tiene `PUBLIC_BASE_URL` como servidor.
- Fallo: La respuesta dice que la credencial no puede leer o que el despliegue no lleva el documento.

## Flujo principal

| Paso | Actor | Sistema |
| --- | --- | --- |
| 1 | Envía `GET /v1/openapi.json`. | Identifica la credencial y comprueba `transcriptions:read`. |
| 2 |  | Lee `openapi.yaml` de `CONTRACTS_DIR` y pone en `servers` `PUBLIC_BASE_URL`, con la descripción "This deployment". |
| 3 | Recibe `200` con el documento como `application/json`. |  |

## Flujos alternativos

| ID | Empieza en el paso | Condición | Comportamiento | Termina |
| --- | --- | --- | --- | --- |
| A1 | 1 | Pide `/v1/openapi.yaml`. | Responde con el mismo documento en YAML (`application/yaml`). | Paso 3 |
| A2 | 1 | Pide `/v1/asyncapi.json` o `/v1/asyncapi.yaml`. | Responde con el documento AsyncAPI tal como se guarda, en JSON o YAML. | Paso 3 |

## Flujos de excepción

| ID | Empieza en el paso | Condición | Comportamiento | Termina |
| --- | --- | --- | --- | --- |
| E1 | 1 | Sin credencial válida, sin `transcriptions:read`, o superado el límite de peticiones. | Responde `401`, `403` o `429`. | Fin |
| E2 | 2 | El despliegue no lleva el documento. | Responde `404 not_found`. | Fin |

## Reglas de negocio

Ninguna.

## Requisitos especiales

| ID | Cómo condiciona este caso de uso |
| --- | --- |
| RNF-005 | Las rutas necesitan `transcriptions:read`. |
| RNF-009 | Los documentos que se sirven son aquellos con los que las pruebas de contrato contrastan el servicio. |

## Puntos de extensión

Ninguno.

## Escenarios

| ID | Camino | Resultado esperado | Cubierto por |
| --- | --- | --- | --- |
| S1 | Flujo principal y A1 | El documento OpenAPI guardado, con este despliegue como servidor, en JSON y YAML | `tests/integration/contracts.spec.ts:25` |
| S2 | A2 | El documento AsyncAPI guardado, en JSON y YAML | `tests/integration/contracts.spec.ts:42` |
| S3 | E1 | `401` sin credencial, `403` sin el permiso | `tests/integration/contracts.spec.ts:53` |
| S4 | E2 | `404` cuando el despliegue no lleva los documentos | `tests/integration/contracts.spec.ts:60` |

## Especificación

Fuente de verdad del comportamiento: [specification.puml](./specification.puml)

![Especificación](./specification.svg)
