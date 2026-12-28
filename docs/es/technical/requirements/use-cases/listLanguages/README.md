---
id: UC-007
name: listLanguages
title: Consultar los idiomas
actor: Requester
package: Catalogue
status: draft
origin: code
sourceOfTruth: code
entryPoints: GET /v1/languages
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
| Actor | Solicitante |
| Actores secundarios | Ninguno: el motor forma parte del sistema. |
| Paquete | Catálogo |
| Objetivo | Saber qué idiomas transcribe el servicio antes de pedir. |
| Tipo | Principal, de apoyo |
| Nivel | Objetivo de usuario |
| Disparador | `GET /v1/languages` |
| Requisito | RF-009 |
| Entidades del dominio | Modelo |

## Contexto

Los idiomas dependen de los modelos que configuró el operador. Un solicitante los consulta para saber si un medio se puede transcribir y con qué modelo. La lista se lee del motor en cada llamada, así que siempre coincide con los modelos que ejecuta el motor.

## Interesados e intereses

| Interesado | Interés |
| --- | --- |
| Solicitante | Saber antes de pedir si un idioma se transcribirá, y con qué modelo. |
| Operador | La lista sigue a los modelos configurados, sin nada que mantener al día a mano. |

## Precondiciones

- El solicitante tiene `transcriptions:read` y está dentro de los límites de peticiones.

## Postcondiciones

- Éxito: El solicitante tiene la lista de códigos de idioma, por orden alfabético, cada uno con el modelo que lo transcribe.
- Fallo: El motor no responde y el servicio lo dice.

## Flujo principal

| Paso | Actor | Sistema |
| --- | --- | --- |
| 1 | Envía `GET /v1/languages`. | Identifica la credencial y comprueba `transcriptions:read`. |
| 2 |  | Pide al motor su capacidad, que lista los modelos elegidos con los idiomas que cada uno transcribe en este motor; la llamada no se registra. |
| 3 |  | Conserva un modelo por idioma y ordena los idiomas. |
| 4 | Recibe `200` con `items`, cada uno con `language` y `model`. |  |

## Flujos alternativos

Ninguno.

## Flujos de excepción

| ID | Empieza en el paso | Condición | Comportamiento | Termina |
| --- | --- | --- | --- | --- |
| E1 | 1 | Sin credencial válida, sin `transcriptions:read`, o superado el límite de peticiones. | Responde `401`, `403` o `429`. | Fin |
| E2 | 2 | El motor no responde, o responde con un error. | Responde `503 engine_unavailable`. | Fin |

## Reglas de negocio

| ID | Regla |
| --- | --- |
| RN-016 | Los modelos salen de la configuración: `ENGINE_MODEL`, `ENGINE_LANGUAGE_MODEL`, `ENGINE_LANGUAGE_ROUTES` y `MODELS_FILE`; un idioma enrutado se lista con su propio modelo. |

## Requisitos especiales

| ID | Cómo condiciona este caso de uso |
| --- | --- |
| RNF-005 | La ruta necesita `transcriptions:read`. |
| RNF-004 | Solo el plano de control llega al motor, con su token. |

## Puntos de extensión

Ninguno.

## Escenarios

| ID | Camino | Resultado esperado | Cubierto por |
| --- | --- | --- | --- |
| S1 | Flujo principal | Los idiomas del motor, cada uno con su modelo | `tests/integration/transcriptions.spec.ts:675` |
| S2 | Paso 2 | Cada modelo responde por los idiomas que transcribe en este motor | `engine/tests/test_catalogue.py:114` |
| S3 | Paso 2, rutas | Un idioma enviado a otro modelo | `engine/tests/test_catalogue.py:44` |
| S4 | E2 | `503 engine_unavailable` | sin cubrir |

## Especificación

Fuente de verdad del comportamiento: [specification.puml](./specification.puml)

![Especificación](./specification.svg)
