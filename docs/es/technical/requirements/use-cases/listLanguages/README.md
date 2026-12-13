---
id: UC-007
name: listLanguages
title: Consultar los idiomas
actor: Requester
package: Catalogue
status: draft
origin: code
sourceOfTruth: code
requirement: RF-009
includes: 
extends: 
---

# UC-007 Consultar los idiomas

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | **Requisitos** | [Análisis](../../../analysis/use-cases/listLanguages/README.md) | [Diseño](../../../design/use-cases/listLanguages/README.md) | [Implementación](../../../implementation/use-cases/listLanguages/README.md) | [Pruebas](../../../implementation/use-cases/listLanguages/README.md#pruebas) |

## Información del caso de uso

| Campo | Valor |
| --- | --- |
| Actor | Requester |
| Paquete | Catalogue |
| Objetivo | Saber qué idiomas transcribe el servicio antes de pedir. |
| Tipo | Principal, de apoyo |
| Nivel | Objetivo de usuario |
| Requisito | RF-009 |
| Entidades del dominio | Model |

## Contexto

Los idiomas dependen de los modelos que configuró el operador. Un solicitante los consulta para saber si un medio se puede transcribir y con qué modelo.

## Precondiciones

- El solicitante tiene `transcriptions:read`.

## Postcondiciones

- Éxito: El solicitante tiene la lista de códigos de idioma y el modelo de cada uno.
- Fallo: El motor no responde y el servicio lo dice.

## Flujo principal

| Paso | Actor | Sistema |
| --- | --- | --- |
| 1 | Envía `GET /v1/languages`. | Pide al motor su capacidad y los idiomas de sus modelos. |
| 2 | Recibe la lista. |  |

## Flujos alternativos

| ID | Empieza en el paso | Condición | Comportamiento | Termina |
| --- | --- | --- | --- | --- |
| A1 | 1 | El motor no responde. | Responde `503 engine_unavailable`. | Fin |

## Reglas de negocio

| ID | Regla |
| --- | --- |
| RN-016 | Los modelos salen de la configuración: `ENGINE_MODEL`, `ENGINE_LANGUAGE_MODEL` y `ENGINE_LANGUAGE_ROUTES`. |

## Especificación

Fuente de verdad del comportamiento: [specification.puml](./specification.puml)

![Especificación](./specification.svg)
