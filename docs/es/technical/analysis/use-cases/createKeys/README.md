---
id: UC-009
name: createKeys
title: Crear claves
status: draft
origin: code
sourceOfTruth: code
---

# UC-009 Crear claves — realización de análisis

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | [Requisitos](../../../requirements/use-cases/createKeys/README.md) | **Análisis** | [Diseño](../../../design/use-cases/createKeys/README.md) | [Implementación](../../../implementation/use-cases/createKeys/README.md) | [Pruebas](../../../implementation/use-cases/createKeys/README.md#pruebas) |

Requisitos: [README](../../../requirements/use-cases/createKeys/README.md)

## Clases participantes

| Clase | Estereotipo | Responsabilidad |
| --- | --- | --- |
| Operador | actor | Ejecuta el comando e instala las entradas. |
| CreateKeysCommand | boundary | Lee los argumentos e imprime. |
| CredentialController | control | Valida los argumentos y crea secretos y pares de claves. |
| Credential | entity | Lo que se imprime. |
| MessageKeys | control | Crea los pares de firma y de cifrado de las claves de eventos. |

## Colaboración

![Colaboración](./collaboration.svg)

## Caminos

| Camino de la especificación | Mensajes |
| --- | --- |
| Flujo principal | 1, 2, 3, 5 |
| A1: claves de eventos | 1, 2, 4, 5 |
| A2: se quita una entrada | sin mensaje: el servicio recarga el fichero de claves |
| E1, E2 | 2 rechaza; el comando sale con 1 |

## Notas

El servicio solo guarda el hash de una clave de servicio. Una clave perdida no se puede recuperar: se crea otra y se quita la entrada antigua.
