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
| Order consumer | boundary | Toma las órdenes de la cola del servicio. |
| Message guard | control | Comprueba la firma y abre los campos sellados. |
| Request intake | control | Aplica las órdenes inscritas por lotes, tipo a tipo, y guarda la solicitud una sola vez. |
| Event outbox | control | Guarda cada evento en la transacción de su cambio. |
| Event relay | boundary | Envía los eventos guardados al bus. |
| Request, Message | entity | La solicitud y las órdenes y eventos que guarda la librería de mensajería. |

## Colaboración

![Colaboración](./collaboration.svg)

## Notas

La orden se confirma en cuanto queda inscrita para el worker. El worker aplica cada tipo de orden dentro de un punto de guardado; una orden que falla se reintenta por separado mientras se aplican las demás. Los eventos los envía después otro proceso, así que un bus caído los retrasa pero nunca los pierde, y un evento nunca anuncia un cambio que se deshizo.
