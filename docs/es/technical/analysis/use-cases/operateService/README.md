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
| Operator | actor | Lee la salud, las cifras y los contadores; atiende las alertas. |
| Operations API, Languages API | boundary | Salud, cola, métricas y capacidad del motor con su reparto. |
| Speech engine | boundary | Sus propios contadores en `/metrics`, entre ellos los de bucles. |
| Operations reader | control | Calcula las cifras a partir de la cola, las llamadas al motor y las métricas del bus. |
| Worker, Retention runner, Media requests | control | Ejecutan la retención y el barrido de medios cuando no hay trabajo, e informan de los trabajos fallidos. |
| Request ledger, Event outbox | control | Hacen fallar la solicitud de un trabajo fallido y guardan `notification_generated`. |
| Job, Request, Transcript, Message | entity | Lo que se cuenta, se borra o se avisa. |

## Colaboración

![Colaboración](./collaboration.svg)

## Caminos

| Camino de la especificación | Mensajes |
| --- | --- |
| Flujo principal | 1 a 9 |
| A1-A2: un trabajo FAILED | 10, 11 |
| A3: alertas del motor | 11 desde Engine outcomes de UC-003 |
| E1-E4 | 1, 2 o 4 rechazados |

## Notas

La retención se ejecuta como trabajos normales de la cola, así que comparte workers, plazos de reserva e intentos con el resto del trabajo. Los contadores del motor, entre ellos los de bucles de repetición, se leen del propio motor, en su red interna.
