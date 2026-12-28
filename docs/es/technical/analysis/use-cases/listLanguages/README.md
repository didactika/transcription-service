---
id: UC-007
name: listLanguages
title: Consultar los idiomas
status: draft
origin: code
sourceOfTruth: code
---

# UC-007 Consultar los idiomas — realización de análisis

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | [Requisitos](../../../requirements/use-cases/listLanguages/README.md) | **Análisis** | [Diseño](../../../design/use-cases/listLanguages/README.md) | [Implementación](../../../implementation/use-cases/listLanguages/README.md) | [Pruebas](../../../implementation/use-cases/listLanguages/README.md#pruebas) |

Requisitos: [README](../../../requirements/use-cases/listLanguages/README.md)

## Clases participantes

| Clase | Estereotipo | Responsabilidad |
| --- | --- | --- |
| Solicitante | actor | Pide los idiomas. |
| API de idiomas | boundary | Comprueba la credencial y el permiso; responde con la lista. |
| ModelController | control | Llama al motor e indica cuándo no responde. |
| Motor de voz | boundary | Conoce sus modelos y los idiomas que cada uno transcribe aquí. |
| Model | entity | Un modelo del catálogo y sus idiomas. |

## Colaboración

![Colaboración](./collaboration.svg)

## Caminos

| Camino de la especificación | Mensajes |
| --- | --- |
| Flujo principal | 1 a 5 |
| E1: credencial, permiso, límite | 1 rechazado |
| E2: motor ausente | 3 falla; 5 responde `503 engine_unavailable` |

## Notas

La lista se lee del motor en cada llamada, así que siempre coincide con los modelos que ejecuta el motor.
