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
| Ejecutor de planificación | control | Hace preparar el medio y planifica las ventanas; pide el medio de una orden sin dirección. |
| Peticiones de medios | control | Pide la dirección de un medio, o una nueva cuando dejó de abrir el medio. |
| Planificador de ventanas | control | Corta las regiones en ventanas entre pausas. |
| Ejecutor de ventanas | control | Hace transcribir una ventana y guarda sus palabras y su review; vuelve a leer un medio perdido. |
| Resultados del motor | control | Decide si una llamada fallida espera, se reintenta o hace fallar la solicitud, y lanza las alertas del motor. |
| Motor de voz | boundary | Lee el audio, encuentra regiones e idiomas y ejecuta los modelos. |
| Detector de bucles | control | Encuentra bucles de repetición en las palabras de cada trozo, hace volver a decodificar el trozo en dos partes, deja fuera lo que vuelve a repetirse e informa de su tramo. |
| TranscriptController, Constructor de segmentos | control | Unen las palabras en segmentos, reúnen el review de cada ventana y guardan el resultado. |
| Registro de solicitudes | control | Cambia el estado de la solicitud y guarda ventanas, palabras y review, con sus eventos. |
| Request, Window, Transcript, ReviewStretch | entity | Lo que se guarda en cada paso. |

## Colaboración

### La planificación

![La planificación](./collaboration.svg)

### Las ventanas

![Las ventanas](./collaboration-windows.svg)

### El ensamblado

![El ensamblado](./collaboration-assembly.svg)

## Caminos

| Camino de la especificación | Mensajes |
| --- | --- |
| Flujo principal | 1, 3 a 10, 13, 14, 16 a 20 |
| A1, A9: medio pedido | 2 lo pide; la planificación espera |
| A2, A3, A4: un idioma, sin habla, idioma sin modelo | 5 planifica; sin habla, 6 pasa a 16 |
| A5, A6, A7, A14: motor lleno, ausente, que rechaza o falla | 13, 15: deciden los resultados |
| A8: medio perdido | 9 responde `404`; 4 y 9 otra vez |
| A10, A11, A12: bucles | 10, 11, 12 |
| A13: sin `review`; A15: solicitud terminada | 14 guarda una vacía; 1 omite el trabajo |
| E1, E2, E3, E7: rechazada | 4 o 5 terminan la solicitud |
| E4, E5: sin intentos o esperas; E6: resultado demasiado grande | 15 la falla; 18 la falla |

## Notas

Cada ejecutor cambia el estado de la solicitud en la misma sentencia que lo comprueba, así que un trabajo que llega después de que su solicitud terminara no hace nada y se omite con su motivo (`details.skippedReason`). El motor admite trabajo por huecos y por un presupuesto de memoria y responde `429` en lugar de quedarse sin memoria. El Loop finder trabaja dentro del motor, sobre cada trozo que decodificó el modelo: nunca hace fallar la solicitud, solo descarta palabras e indica dónde.
