---
id: UC-004
name: followTranscription
title: Seguir las transcripciones
status: draft
origin: code
sourceOfTruth: code
---

# UC-004 Seguir las transcripciones — realización de análisis

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | [Requisitos](../../../requirements/use-cases/followTranscription/README.md) | **Análisis** | [Diseño](../../../design/use-cases/followTranscription/README.md) | [Implementación](../../../implementation/use-cases/followTranscription/README.md) | [Pruebas](../../../implementation/use-cases/followTranscription/README.md#pruebas) |

Requisitos: [README](../../../requirements/use-cases/followTranscription/README.md)

## Clases participantes

| Clase | Estereotipo | Responsabilidad |
| --- | --- | --- |
| Requester | actor | Lee una solicitud o una página de ellas. |
| Transcriptions API | boundary | Comprueba la credencial, el permiso y la consulta; lee una solicitud o una página. |
| Request reader | control | Aplica la visibilidad, los filtros y la paginación por número o por cursor. |
| Request views | control | Convierte una solicitud guardada en lo que muestra la API. |
| Request | entity | La solicitud guardada. |

## Colaboración

![Colaboración](./collaboration.svg)

## Caminos

| Camino de la especificación | Mensajes |
| --- | --- |
| Flujo principal | 1 a 4 |
| A1: `transcriptions:read_all` | 3 sin el filtro del propietario |
| E1-E3, E5-E6: credencial, permiso, consulta, cursor | 1 o 2 rechazados con `400`, `401`, `403`, `429` |
| E4: solicitud de otro solicitante | 3 no encuentra nada; `404` |

## Notas

En la API el estado va en minúsculas; en la base de datos es el enumerado `RequestStatus`, y cada valor significa una sola cosa. `stage` y `waiting_for` dan más detalle dentro de un estado, y `failure.side` distingue una solicitud rechazada de una fallida. El historial se escribe en la misma sentencia que cada cambio de estado, con su motivo de un conjunto cerrado.
