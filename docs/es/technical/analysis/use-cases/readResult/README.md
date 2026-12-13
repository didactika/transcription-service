---
id: UC-005
name: readResult
title: Leer un resultado
status: draft
origin: code
sourceOfTruth: code
---

# UC-005 Leer un resultado — realización de análisis

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | [Requisitos](../../../requirements/use-cases/readResult/README.md) | **Análisis** | [Diseño](../../../design/use-cases/readResult/README.md) | [Implementación](../../../implementation/use-cases/readResult/README.md) | [Pruebas](../../../implementation/use-cases/readResult/README.md#pruebas) |

Requisitos: [README](../../../requirements/use-cases/readResult/README.md)

## Clases participantes

| Clase | Estereotipo | Responsabilidad |
| --- | --- | --- |
| Transcriptions API | boundary | Devuelve el resultado. |
| Request reader | control | Comprueba visibilidad, estado y caducidad. |
| Subtitle formats | control | Escribe WebVTT, SubRip y texto. |
| Transcript | entity | Los segmentos y palabras guardados. |

## Colaboración

![Colaboración](./collaboration.svg)

## Notas

La huella (`sha256`) y el tamaño se calculan sobre el JSON canónico de los segmentos, así que cualquier lector obtiene la misma huella sea cual sea el orden de las claves.
