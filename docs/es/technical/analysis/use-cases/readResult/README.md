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
| Requester | actor | Pide el resultado en un formato. |
| Transcriptions API | boundary | Comprueba la credencial, el permiso y la consulta; devuelve el resultado con su tipo de contenido. |
| Request reader | control | Comprueba la visibilidad, el estado y la caducidad. |
| Request views | control | Escribe el resultado JSON, con `review` y las palabras si se piden. |
| Subtitle formats | control | Escribe WebVTT, SubRip y texto. |
| Request, Transcript, Review stretch | entity | La solicitud, sus segmentos y palabras guardados, y los tramos dejados fuera. |

## Colaboración

![Colaboración](./collaboration.svg)

## Caminos

| Camino de la especificación | Mensajes |
| --- | --- |
| Flujo principal, A3, A4 | 1, 2, 3, 4, 5 |
| A1, A2: subtítulos o texto | 1, 2, 3, 4, 6 |
| E3-E4: no visible o no completada | 3 responde `404` o `409` |
| E5: pasada su retención | 4 no encuentra transcripción; `410` |

## Notas

La huella (`sha256`) y el tamaño se calculan sobre el JSON canónico de los segmentos, así que cualquier lector obtiene la misma huella sea cual sea el orden de las claves. `review` solo viaja en el JSON: los subtítulos y el texto llevan únicamente los segmentos.
