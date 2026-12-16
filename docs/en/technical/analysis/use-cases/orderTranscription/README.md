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
| Ordering service | actor | Sends `transcribe_media` and `provide_media`, receives the events. |
| Order consumer | boundary | Takes the orders from the queue of the service and records them for the worker. |
| Message guard | control | Checks the signature and opens the sealed fields. |
| Worker | boundary | Claims the recorded orders and applies them in batches. |
| Request intake | control | Applies the orders kind by kind, stores each request once and takes the media given. |
| Address check | control | Decides whether an address may be read. |
| Media requests | control | Asks for the medium when the turn of a request without address comes, and asks again. |
| Request ledger | control | Changes the status of the request and saves its event. |
| Event outbox | control | Saves every event in the transaction of its change. |
| Event relay | boundary | Sends the saved events to the bus. |
| Request, Job, Message | entity | The request, the jobs of the orders, the orders and events kept by the messaging library. |

## Collaboration

![Collaboration](./collaboration.svg)

## Paths

| Path of the specification | Messages |
| --- | --- |
| Main flow | 1 to 9, then 13 to 15 |
| A1: delivered again | 2 finds the message id in the inbox |
| A2: `request.uuid` known or past its retention | 7 creates nothing |
| A3-A5: medium asked for | 10, 11, then 12 with `provide_media` through 1 to 7 |
| A8: address expired | 10 again from UC-003 |
| E1-E2: signature or schema | 3 or 4 acknowledges and stops |
| E4, E7, E8: address refused, questions run out | 8 rejects the request; 13 `transcription_failed` |
| E5-E6: a kind of order fails | 6 retries one by one; out of attempts the ledger fails the request |

## Notes

The order is acknowledged as soon as it is recorded for the worker. The worker applies cancellations first, then the media given, then the new requests, each kind inside a savepoint; an order that fails is tried again on its own while the others are applied. The events are sent later by another process, so a broken bus delays them but never loses them, and an event never announces a change that was rolled back.
