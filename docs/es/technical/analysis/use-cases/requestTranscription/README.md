---
id: UC-001
name: requestTranscription
title: Pedir una transcripción
status: draft
origin: code
sourceOfTruth: code
---

# UC-001 Pedir una transcripción — realización de análisis

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | [Requisitos](../../../requirements/use-cases/requestTranscription/README.md) | **Análisis** | [Diseño](../../../design/use-cases/requestTranscription/README.md) | [Implementación](../../../implementation/use-cases/requestTranscription/README.md) | [Pruebas](../../../implementation/use-cases/requestTranscription/README.md#pruebas) |

Requisitos: [README](../../../requirements/use-cases/requestTranscription/README.md)

## Clases participantes

| Clase | Estereotipo | Responsabilidad |
| --- | --- | --- |
| Transcriptions API | boundary | Recibe la solicitud y responde con su vista. |
| Request intake | control | Valida, aplica la idempotencia y guarda la solicitud con su trabajo de planificación. |
| Address check | control | Decide si una dirección se puede leer. |
| Request ledger | control | Hace fallar una orden cuya dirección no se puede leer, con su evento. |
| Request, Job | entity | La solicitud guardada y el trabajo que la planifica. |

## Colaboración

![Colaboración](./collaboration.svg)

## Notas

La dirección se comprueba dos veces: aquí, antes de guardar nada, y de nuevo en el motor, que además comprueba cada dirección a la que resuelve el nombre y que cada redirección sigue en HTTPS y en direcciones públicas. La comprobación de aquí evita que una dirección mala cueste un trabajo.
