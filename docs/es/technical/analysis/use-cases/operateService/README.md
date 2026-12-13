---
id: UC-008
name: operateService
title: Operar el servicio
status: draft
origin: code
sourceOfTruth: code
---

# UC-008 Operar el servicio — realización de análisis

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | [Requisitos](../../../requirements/use-cases/operateService/README.md) | **Análisis** | [Diseño](../../../design/use-cases/operateService/README.md) | [Implementación](../../../implementation/use-cases/operateService/README.md) | [Pruebas](../../../implementation/use-cases/operateService/README.md#pruebas) |

Requisitos: [README](../../../requirements/use-cases/operateService/README.md)

## Clases participantes

| Clase | Estereotipo | Responsabilidad |
| --- | --- | --- |
| Operations API | boundary | Salud, cola, métricas y motor. |
| Operations reader | control | Calcula las cifras a partir de la cola y del registro de llamadas. |
| Service worker, Retention runner | control | Ejecutan la retención y avisan de los trabajos fallidos. |
| Job, Call log, Request | entity | Lo que se cuenta y se borra. |

## Colaboración

![Colaboración](./collaboration.svg)

## Notas

La retención se ejecuta como trabajos normales de la cola, así que comparte workers, plazos de reserva e intentos con el resto del trabajo.
