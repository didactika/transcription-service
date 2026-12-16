---
id: UC-002
name: orderTranscription
title: Order a transcription on the bus
status: draft
origin: code
sourceOfTruth: code
---

# UC-002 Order a transcription on the bus — analysis realization

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | [Requirements](../../../requirements/use-cases/orderTranscription/README.md) | **Analysis** | [Design](../../../design/use-cases/orderTranscription/README.md) | [Implementation](../../../implementation/use-cases/orderTranscription/README.md) | [Tests](../../../implementation/use-cases/orderTranscription/README.md#tests) |

Requirements: [README](../../../requirements/use-cases/orderTranscription/README.md)

## Participating classes

| Class | Stereotype | Responsibility |
| --- | --- | --- |
| Order consumer | boundary | Takes the orders from the queue of the service. |
| Message guard | control | Checks the signature and opens the sealed fields. |
| Request intake | control | Applies the recorded orders in batches, kind by kind, and stores the request once. |
| Event outbox | control | Saves every event in the transaction of its change. |
| Event relay | boundary | Sends the saved events to the bus. |
| Request, Message | entity | The request and the orders and events kept by the messaging library. |

## Collaboration

![Collaboration](./collaboration.svg)

## Notes

The order is acknowledged as soon as it is recorded for the worker. The worker applies each kind of order inside a savepoint; an order that fails is tried again on its own while the others are applied. The events are sent later by another process, so a broken bus delays them but never loses them, and an event never announces a change that was rolled back.
