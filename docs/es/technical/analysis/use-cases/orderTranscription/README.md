---
id: UC-002
name: orderTranscription
title: Pedir una transcripción por el bus
status: draft
origin: code
sourceOfTruth: code
---

# UC-002 Pedir una transcripción por el bus — realización de análisis

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | [Requisitos](../../../requirements/use-cases/orderTranscription/README.md) | **Análisis** | [Diseño](../../../design/use-cases/orderTranscription/README.md) | [Implementación](../../../implementation/use-cases/orderTranscription/README.md) | [Pruebas](../../../implementation/use-cases/orderTranscription/README.md#pruebas) |

Requisitos: [README](../../../requirements/use-cases/orderTranscription/README.md)

## Clases participantes

| Clase | Estereotipo | Responsabilidad |
| --- | --- | --- |
| Servicio que ordena | actor | Envía `transcribe_media` y `provide_media` y recibe los eventos. |
| Consumidor de órdenes | boundary | Toma las órdenes de la cola del servicio y las anota para el worker. |
| Guardián de mensajes | control | Comprueba la firma y abre los campos sellados. |
| Worker | boundary | Toma las órdenes anotadas y las aplica por lotes. |
| RequestController | control | Aplica las órdenes tipo a tipo, guarda cada solicitud una sola vez y toma los medios dados. |
| Comprobación de direcciones | control | Decide si una dirección se puede leer. |
| Peticiones de medios | control | Pide el medio cuando llega el turno de una solicitud sin dirección, y lo vuelve a pedir. |
| Registro de solicitudes | control | Cambia el estado de la solicitud y guarda su evento. |
| Bandeja de salida de eventos | control | Guarda cada evento en la transacción de su cambio. |
| Emisor de eventos | boundary | Envía los eventos guardados al bus. |
| Request, Job, Message | entity | La solicitud, los trabajos de las órdenes, y las órdenes y eventos que guarda la librería de mensajería. |

## Colaboración

### Anotación y aplicación de las órdenes

![Anotación y aplicación de las órdenes](./collaboration.svg)

### El medio pedido

![El medio pedido](./collaboration-media.svg)

### Los eventos

![Los eventos](./collaboration-events.svg)

## Caminos

| Camino de la especificación | Mensajes |
| --- | --- |
| Flujo principal | 1, 2, 3, 4, 5, 6, 7, 8 y después 16 a 19 |
| A1: entregada otra vez | 2 encuentra el id del mensaje |
| A2: `request.uuid` conocido o borrado | 7 no crea nada |
| A3, A4, A5, A6, A7: medio pedido | 9, 10, 11 y después 12, 13, 14 |
| A8: dirección caducada | 15, desde UC-003 |
| A9, A10, A11, A12: partes, revisión, cancelada, nadie escucha | 16, 17, 18, 19 |
| E1, E2, E3: firma, esquema, sin anotar | 3 o 4 paran |
| E4, E7, E8: dirección rechazada, peticiones agotadas | 6, 10 o 14 rechazan la solicitud |
| E5, E6: falla un tipo de orden | 5 reintenta una a una; sin intentos la solicitud falla |
| E9: rechazada o fallida; E10: transcript_mode no admitido | 16 guarda `transcription_failed`; 8 la guarda y UC-003 la rechaza |

## Notas

La orden se confirma en cuanto queda anotada para el worker. El worker aplica primero las cancelaciones, después los medios dados y después las solicitudes nuevas, cada tipo dentro de un punto de guardado; una orden que falla se vuelve a intentar por separado mientras se aplican las demás. Los eventos los envía después otro proceso, así que un bus caído los retrasa pero nunca los pierde, y un evento nunca anuncia un cambio que se deshizo.
