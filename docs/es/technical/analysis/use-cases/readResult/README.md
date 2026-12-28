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
| Solicitante | actor | Pide el resultado en un formato. |
| API de transcripciones | boundary | Comprueba la credencial, el permiso y la consulta; devuelve el resultado con su tipo de contenido. |
| RequestController | control | Comprueba la visibilidad, el estado y la caducidad. |
| Vistas de la solicitud | control | Escribe el resultado JSON, con `review` y las palabras si se piden. |
| Formatos de subtítulos | control | Escribe WebVTT, SubRip y texto. |
| Request, Transcript, ReviewStretch | entity | La solicitud, sus segmentos y palabras guardados, y los tramos dejados fuera. |

## Colaboración

![Colaboración](./collaboration.svg)

## Caminos

| Camino de la especificación | Mensajes |
| --- | --- |
| Flujo principal | 1, 2, 3, 4, 5 |
| A1, A2: subtítulos o texto | 1, 2, 3, 4, 6 |
| A3, A4: revisión, palabras | 5, 5a |
| A5: `transcriptions:read_all` | 3 encuentra cualquier solicitud |
| E1, E2: credencial, consulta | 2 rechazado |
| E3, E4: no visible o sin completar | 3 responde `404` o `409` |
| E5: pasada su retención | 4 no encuentra la transcripción; `410` |

## Notas

La huella (`sha256`) y el tamaño se calculan sobre el JSON canónico de los segmentos, así que cualquier lector obtiene la misma huella sea cual sea el orden de las claves. `review` solo viaja en el JSON: los subtítulos y el texto llevan únicamente los segmentos.
