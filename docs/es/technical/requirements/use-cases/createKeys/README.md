---
id: UC-009
name: createKeys
title: Crear claves
actor: Operator
package: Operations
status: draft
origin: code
sourceOfTruth: code
entryPoints: main.keys
requirement: RF-012
includes: 
extends: 
---

# UC-009 Crear claves

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | **Requisitos** | [Análisis](../../../analysis/use-cases/createKeys/README.md) | [Diseño](../../../design/use-cases/createKeys/README.md) | [Implementación](../../../implementation/use-cases/createKeys/README.md) | [Pruebas](../../../implementation/use-cases/createKeys/README.md#pruebas) |

## Información del caso de uso

| Campo | Valor |
| --- | --- |
| Actor | Operador |
| Actores secundarios | El cliente que recibe la clave de servicio; los demás servicios que añaden las claves de eventos a sus ficheros. |
| Paquete | Operaciones |
| Objetivo | Dar a un cliente una clave de servicio, o dar al servicio las claves que firman y abren sus mensajes. |
| Tipo | Principal, de apoyo |
| Nivel | Objetivo de usuario |
| Disparador | `node dist/main.keys.js` (el script `keys` de la imagen) |
| Requisito | RF-012 |
| Entidades del dominio | Credencial, Mensaje |

## Contexto

La API acepta claves de servicio desde un fichero, y los mensajes se pueden firmar y sellar. El comando `keys` de la imagen crea los dos tipos de claves, las imprime y termina; nunca escribe una clave en ningún sitio por su cuenta, así que el operador decide adónde va cada una.

## Interesados e intereses

| Interesado | Interés |
| --- | --- |
| Operador | Una clave y su entrada listas para pegar, creadas sin tocar ningún proceso en marcha ni ninguna base de datos. |
| Cliente | Recibe su clave una sola vez; el servicio solo guarda su hash Argon2id. |
| Otros servicios | Reciben las claves públicas y las huellas que necesitan para comprobar las firmas del servicio y sellar campos para él. |

## Precondiciones

- El operador puede ejecutar la imagen del servicio.

## Postcondiciones

- Éxito: El operador tiene la clave y la entrada que añadir a `AUTH_KEYS_FILE`, o las dos claves privadas de los mensajes y las entradas para los ficheros de claves de los demás servicios.
- Fallo: El comando dice qué está mal, no crea nada y termina con el estado 1.

## Flujo principal

| Paso | Actor | Sistema |
| --- | --- | --- |
| 1 | Ejecuta `keys --id <id> --scopes <scopes> [--expires <date>]`. | Comprueba el identificador (letras, dígitos, `_` y `-`, hasta 64), los permisos frente a los permisos del servicio y la fecha. |
| 2 |  | Crea un secreto aleatorio y su hash Argon2id. |
| 3 | Recibe la clave, para entregarla al cliente una sola vez, y la entrada para `AUTH_KEYS_FILE` con el identificador, el hash, los permisos y la caducidad. |  |
| 4 | Añade la entrada a `AUTH_KEYS_FILE`. | El servicio toma la nueva clave en `AUTH_KEYS_RELOAD_SECONDS`, sin reiniciar. |

## Flujos alternativos

| ID | Empieza en el paso | Condición | Comportamiento | Termina |
| --- | --- | --- | --- | --- |
| A1 | 1 | Ejecuta `keys --event-keys --namespace <namespace> [--types a,b]`. | Crea un par de firma Ed25519 y un par de cifrado X25519, e imprime las dos claves privadas y, con sus huellas, la entrada para el `EVENT_TRUSTED_KEYS_FILE` (tipos `<namespace>.*` o los de `--types`) y la entrada para el `EVENT_RECIPIENT_KEYS_FILE` de los demás servicios. | Fin |
| A2 | 4 | El operador quita una entrada de `AUTH_KEYS_FILE`. | La clave deja de aceptarse en `AUTH_KEYS_RELOAD_SECONDS`, sin reiniciar. | Fin |

## Flujos de excepción

| ID | Empieza en el paso | Condición | Comportamiento | Termina |
| --- | --- | --- | --- | --- |
| E1 | 1 | Falta el identificador o no es válido, no hay ningún permiso o hay uno desconocido, o la fecha no es ISO 8601. | Imprime el error; no se crea nada; estado de salida 1. | Fin |
| E2 | A1 | Falta el espacio de nombres o no es válido, o `--types` no nombra ningún tipo. | Imprime el error; no se crea nada; estado de salida 1. | Fin |

## Reglas de negocio

| ID | Regla |
| --- | --- |
| RN-015 | Una clave quitada de `AUTH_KEYS_FILE` deja de aceptarse sin reiniciar, en `AUTH_KEYS_RELOAD_SECONDS`. |
| RN-013 | Las claves creadas con `--event-keys` son las que firman los eventos y abren los campos sellados de las órdenes. |

## Requisitos especiales

| ID | Cómo condiciona este caso de uso |
| --- | --- |
| RNF-005 | De una clave de servicio solo se guarda el hash; una clave perdida se sustituye, nunca se recupera. |
| RNF-006 | La firma y el sellado se configuran por separado con las claves que se imprimen aquí. |

## Puntos de extensión

Ninguno.

## Escenarios

| ID | Camino | Resultado esperado | Cubierto por |
| --- | --- | --- | --- |
| S1 | Flujo principal | Solo se leen claves bien formadas; una clave válida se acepta con sus permisos, una cambiada se rechaza | `tests/unit/auth.spec.ts:25`, `tests/unit/auth.spec.ts:31` |
| S2 | Paso 3, caducidad | Una clave caducada o desactivada se rechaza, también mientras se recuerda | `tests/unit/auth.spec.ts:40`, `tests/unit/auth.spec.ts:46` |
| S3 | A2 | Una clave quitada del fichero deja de aceptarse sin reiniciar | `tests/unit/auth.spec.ts:57` |
| S4 | A1 | Una comprobación sin sus claves, o un fichero de clave que no es una clave, se rechaza al arrancar | `tests/unit/message-security.spec.ts:96` |
| S5 | E1 y E2 | Los errores del comando | `tests/unit/keys-command.spec.ts:201` |

## Especificación

Fuente de verdad del comportamiento: [specification.puml](./specification.puml)

![Especificación](./specification.svg)
