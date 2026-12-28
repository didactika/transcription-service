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
| Solicitante | actor | Pide con una dirección y unas opciones. |
| API de transcripciones | boundary | Comprueba la credencial y el permiso, recibe la solicitud y responde con su vista. |
| RequestController | control | Valida el cuerpo, aplica la idempotencia y hace guardar la solicitud con su trabajo de planificación. |
| Comprobación de direcciones | control | Decide si una dirección se puede leer. |
| Registro de solicitudes | control | Crea la solicitud en `queued` con su historial y encola su planificación, en una sola transacción. |
| Request, Job | entity | La solicitud guardada y el trabajo que la planifica. |

## Colaboración

![Colaboración](./collaboration.svg)

## Caminos

| Camino de la especificación | Mensajes |
| --- | --- |
| Flujo principal | 1 a 8 |
| A1, A2: `request.uuid` repetido | 4 o 5 lo encuentran; 8 responde `200` |
| A3: motor ausente para las opciones | 2 sigue |
| E1, E2, E3: credencial, permiso, límite | la API rechaza 1 |
| E4, E5, E9: cuerpo y opciones | 2 se rechaza (`400`, `413`, `415`, `422`) |
| E6: dirección | 3 responde que no; `422` |
| E7, E8: `request.uuid` de otro o ya borrado | 4 lo encuentra; `409` |

## Notas

La dirección se comprueba dos veces: aquí, antes de guardar nada, y de nuevo en el motor, que además comprueba cada dirección a la que resuelve el nombre y que cada redirección sigue en HTTPS y en direcciones públicas. La comprobación de aquí evita que una dirección mala cueste un trabajo.
