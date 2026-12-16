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
| Ordering service | actor | Envía `transcribe_media` y `provide_media` y recibe los eventos. |
| Order consumer | boundary | Toma las órdenes de la cola del servicio y las anota para el worker. |
| Message guard | control | Comprueba la firma y abre los campos sellados. |
| Worker | boundary | Toma las órdenes anotadas y las aplica por lotes. |
| Request intake | control | Aplica las órdenes tipo a tipo, guarda cada solicitud una sola vez y toma los medios dados. |
| Address check | control | Decide si una dirección se puede leer. |
| Media requests | control | Pide el medio cuando llega el turno de una solicitud sin dirección, y lo vuelve a pedir. |
| Request ledger | control | Cambia el estado de la solicitud y guarda su evento. |
| Event outbox | control | Guarda cada evento en la transacción de su cambio. |
| Event relay | boundary | Envía los eventos guardados al bus. |
| Request, Job, Message | entity | La solicitud, los trabajos de las órdenes, y las órdenes y eventos que guarda la librería de mensajería. |

## Colaboración

![Colaboración](./collaboration.svg)

## Caminos

| Camino de la especificación | Mensajes |
| --- | --- |
| Flujo principal | 1 a 9, después 13 a 15 |
| A1: entregada otra vez | 2 encuentra el identificador del mensaje en la bandeja de entrada |
| A2: `request.uuid` conocido o pasado su retención | 7 no crea nada |
| A3-A5: medio pedido | 10, 11, después 12 con `provide_media` a través de 1 a 7 |
| A8: dirección caducada | 10 de nuevo desde UC-003 |
| E1-E2: firma o esquema | 3 o 4 confirma y se detiene |
| E4, E7, E8: dirección rechazada, peticiones agotadas | 8 rechaza la solicitud; 13 `transcription_failed` |
| E5-E6: falla un tipo de orden | 6 reintenta una a una; sin intentos, el registro hace fallar la solicitud |

## Notas

La orden se confirma en cuanto queda anotada para el worker. El worker aplica primero las cancelaciones, después los medios dados y después las solicitudes nuevas, cada tipo dentro de un punto de guardado; una orden que falla se vuelve a intentar por separado mientras se aplican las demás. Los eventos los envía después otro proceso, así que un bus caído los retrasa pero nunca los pierde, y un evento nunca anuncia un cambio que se deshizo.
