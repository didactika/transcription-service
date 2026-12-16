---
id: UC-003
name: transcribeMedium
title: Transcribir un medio
status: draft
origin: code
sourceOfTruth: code
---

# UC-003 Transcribir un medio — realización de análisis

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | [Requisitos](../../../requirements/use-cases/transcribeMedium/README.md) | **Análisis** | [Diseño](../../../design/use-cases/transcribeMedium/README.md) | [Implementación](../../../implementation/use-cases/transcribeMedium/README.md) | [Pruebas](../../../implementation/use-cases/transcribeMedium/README.md#pruebas) |

Requisitos: [README](../../../requirements/use-cases/transcribeMedium/README.md)

## Clases participantes

| Clase | Estereotipo | Responsabilidad |
| --- | --- | --- |
| Worker | boundary | Toma los trabajos de la cola y entrega cada tipo a su ejecutor; reparte los huecos entre las solicitudes. |
| Plan runner | control | Hace preparar el medio y planifica las ventanas; pide el medio de una orden sin dirección. |
| Media requests | control | Pide la dirección de un medio, o una nueva cuando dejó de abrir el medio. |
| Window planner | control | Corta las regiones en ventanas entre pausas. |
| Window runner | control | Hace transcribir una ventana y guarda sus palabras y su review; vuelve a leer un medio perdido. |
| Engine outcomes | control | Decide si una llamada fallida espera, se reintenta o hace fallar la solicitud, y lanza las alertas del motor. |
| Speech engine | boundary | Lee el audio, encuentra regiones e idiomas y ejecuta los modelos. |
| Loop finder | control | Encuentra bucles de repetición en las palabras de cada trozo, hace volver a decodificar el trozo en dos partes, deja fuera lo que vuelve a repetirse e informa de su tramo. |
| Assembly runner, Segment builder | control | Unen las palabras en segmentos, reúnen el review de cada ventana y guardan el resultado. |
| Request ledger | control | Cambia el estado de la solicitud y guarda ventanas, palabras y review, con sus eventos. |
| Request, Window, Transcript, Review stretch | entity | Lo que se guarda en cada paso. |

## Colaboración

![Colaboración](./collaboration.svg)

## Caminos

| Camino de la especificación | Mensajes |
| --- | --- |
| Flujo principal | 1 a 17 |
| A1, A9: medio pedido | 2 lo pide a Media requests; el plan espera |
| A3: sin habla | 6 pasa directamente al montaje (14) |
| A5-A7, A14, E3-E5: motor lleno, ausente, que rechaza el token o que falla | 4 o 9 responden con un error; Engine outcomes decide |
| A8: medio perdido | 9 responde `404`; el Window runner repite 3 y después 9 |
| A10: bucle recuperado | 10 encuentra un bucle; 11 vuelve a decodificar el trozo; las palabras nuevas lo sustituyen |
| A11: bucle cortado | 11 vuelve a dar bucle; 12 informa del tramo; 13 lo guarda en la ventana |
| E1, E2, E6: rechazada o fallida | el registro termina la solicitud con su código |

## Notas

Cada ejecutor cambia el estado de la solicitud en la misma sentencia que lo comprueba, así que un trabajo que llega después de que su solicitud terminara no hace nada y se omite con su motivo (`details.skippedReason`). El motor admite trabajo por huecos y por un presupuesto de memoria y responde `429` en lugar de quedarse sin memoria. El Loop finder trabaja dentro del motor, sobre cada trozo que decodificó el modelo: nunca hace fallar la solicitud, solo descarta palabras e indica dónde.
