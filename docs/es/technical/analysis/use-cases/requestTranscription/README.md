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
| Requester | actor | Pide con una dirección y unas opciones. |
| Transcriptions API | boundary | Comprueba la credencial y el permiso, recibe la solicitud y responde con su vista. |
| Request intake | control | Valida el cuerpo, aplica la idempotencia y hace guardar la solicitud con su trabajo de planificación. |
| Address check | control | Decide si una dirección se puede leer. |
| Request ledger | control | Crea la solicitud en `queued` con su historial y encola su planificación, en una sola transacción. |
| Request, Job | entity | La solicitud guardada y el trabajo que la planifica. |

## Colaboración

![Colaboración](./collaboration.svg)

## Caminos

| Camino de la especificación | Mensajes |
| --- | --- |
| Flujo principal | 1, 2, 3, 4, 5, 6, 7 |
| A1, A2: `request.uuid` repetido | 4 lo encuentra; 8 responde `200` |
| E1-E3: credencial, permiso, límite | la API rechaza 1 |
| E4-E5: cuerpo | la recepción rechaza 2 (`400`, `413`, `415`) |
| E6: dirección | 3 responde "no"; `422` |
| E7-E8: `request.uuid` de otro solicitante o pasado su retención | 4 lo encuentra; `409` |

## Notas

La dirección se comprueba dos veces: aquí, antes de guardar nada, y de nuevo en el motor, que además comprueba cada dirección a la que resuelve el nombre y que cada redirección sigue en HTTPS y en direcciones públicas. La comprobación de aquí evita que una dirección mala cueste un trabajo.
