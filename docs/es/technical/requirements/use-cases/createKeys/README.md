---
id: UC-009
name: createKeys
title: Crear claves
actor: Operator
package: Operations
status: draft
origin: code
sourceOfTruth: code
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
| Actor | Operator |
| Paquete | Operations |
| Objetivo | Dar a un cliente una clave de servicio, o dar al servicio las claves que firman y abren sus mensajes. |
| Tipo | Principal, de apoyo |
| Nivel | Objetivo de usuario |
| Requisito | RF-012 |
| Entidades del dominio | Service key, Message keys |

## Contexto

La API acepta claves de servicio desde un fichero, y los mensajes se pueden firmar y sellar. El comando `keys` de la imagen crea los dos tipos de claves, las imprime y termina; nunca escribe una clave en ningún sitio por su cuenta.

## Precondiciones

- El operador puede ejecutar la imagen del servicio.

## Postcondiciones

- Éxito: El operador tiene la clave y la línea que añadir a `AUTH_KEYS_FILE`, o las claves de mensajería y las entradas para los ficheros de claves de los demás servicios.
- Fallo: El comando dice qué está mal y no crea nada.

## Flujo principal

| Paso | Actor | Sistema |
| --- | --- | --- |
| 1 | Ejecuta `keys --id <id> --scopes <permisos> [--expires <fecha>]`. | Crea un secreto, su hash Argon2id y la entrada del fichero de claves. |
| 2 |  | Imprime la clave, para entregarla al cliente una vez, y la entrada. |
| 3 | Ejecuta `keys --event-keys --namespace <espacio> [--types a,b]`. | Crea un par de firma Ed25519 y un par de cifrado X25519 con sus huellas, e imprime las entradas que necesitan los demás servicios. |

## Flujos alternativos

| ID | Empieza en el paso | Condición | Comportamiento | Termina |
| --- | --- | --- | --- | --- |
| A1 | 1 | Falta o es incorrecto el identificador, un permiso, la fecha o el espacio de nombres. | Imprime el error; no se crea nada. | Fin |

## Reglas de negocio

| ID | Regla |
| --- | --- |
| RN-015 | Una clave quitada de `AUTH_KEYS_FILE` deja de aceptarse sin reiniciar, en `AUTH_KEYS_RELOAD_SECONDS`. |

## Especificación

Fuente de verdad del comportamiento: [specification.puml](./specification.puml)

![Especificación](./specification.svg)
