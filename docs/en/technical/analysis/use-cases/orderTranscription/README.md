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
| RequestController | control | Applies the orders kind by kind, stores each request once and takes the media given. |
| Address check | control | Decides whether an address may be read. |
| Media requests | control | Asks for the medium when the turn of a request without address comes, and asks again. |
| Request ledger | control | Changes the status of the request and saves its event. |
| Event outbox | control | Saves every event in the transaction of its change. |
| Event relay | boundary | Sends the saved events to the bus. |
| Request, Job, Message | entity | The request, the jobs of the orders, the orders and events kept by the messaging library. |

## Collaboration

### Recording and applying the orders

![Recording and applying the orders](./collaboration.svg)

### The medium asked for

![The medium asked for](./collaboration-media.svg)

### The events

![The events](./collaboration-events.svg)

## Paths

| Path of the specification | Messages |
| --- | --- |
| Main flow | 1, 2, 3, 4, 5, 6, 7, 8, then 16 to 19 |
| A1: delivered again | 2 finds the message id in the inbox |
| A2: `request.uuid` known or past its retention | 7 creates nothing |
| A3, A4, A5, A6, A7: medium asked for | 9, 10, 11, then 12, 13, 14 |
| A8: address expired | 15, from UC-003 |
| A9, A10, A11, A12: parts, review, canceled, nobody listens | 16, 17, 18, 19 |
| E1, E2, E3: signature, schema, not recorded | 3 or 4 stops |
| E4, E7, E8: address refused, questions run out | 6, 10 or 14 reject the request |
| E5, E6: a kind of order fails | 5 retries one by one; out of attempts the request fails |
| E9: rejected or failed; E10: transcript_mode not supported | 16 saves `transcription_failed`; 8 stores it and UC-003 refuses it |

## Notes

The order is acknowledged as soon as it is recorded for the worker. The worker applies cancellations first, then the media given, then the new requests, each kind inside a savepoint; an order that fails is tried again on its own while the others are applied. The events are sent later by another process, so a broken bus delays them but never loses them, and an event never announces a change that was rolled back.
