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
| Operator | actor | Ejecuta el comando e instala las entradas. |
| keys command | boundary | Lee los argumentos e imprime. |
| Key factory | control | Valida los argumentos y crea secretos y pares de claves. |
| Credential, Message keys | entity | Lo que se imprime. |

## Colaboración

![Colaboración](./collaboration.svg)

## Caminos

| Camino de la especificación | Mensajes |
| --- | --- |
| Flujo principal | 1, 2, 3, 5 |
| A1: claves de eventos | 1, 2, 4, 5 |
| E1-E2 | 2 rechaza; el comando termina con 1 |

## Notas

El servicio solo guarda el hash de una clave de servicio. Una clave perdida no se puede recuperar: se crea otra y se quita la entrada antigua.
