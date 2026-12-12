---
title: Use cases
summary: The six use cases of the service, ask, transcribe, follow and read, cancel, order and listen, and operate, each with the business rules that govern it.
order: 20
---

# Use cases

This document says who uses the service and for what. Each case lists the rules that govern it. The rules are numbered `BR-1` to `BR-12` and are referred to by those numbers in [Traceability](../implementation/traceability.md).

## Actors

| Actor | Who |
|---|---|
| Requester | An application or a person with a service key or a token |
| Ordering service | A service that sends orders on the message bus and listens to the events |
| Operator | Whoever runs the service |

## UC-1 Ask for a transcription

The requester gives the address of a medium and, optionally, its own `request.uuid`, a `reference`, a priority, the languages expected and the shape of the segments. The service checks the address, stores the request and queues its plan.

| Rule | Statement |
|---|---|
| BR-1 | A repeated `request.uuid` creates no new work |
| BR-2 | An address that is not HTTPS, that carries credentials, that points to a private network or to a host outside `MEDIA_ALLOWED_HOSTS` is refused |

## UC-2 Transcribe a medium

The worker has the engine read the audio and find the speech and its languages. It cuts the speech into windows between regions, has the windows transcribed in parallel and assembles the segments.

| Rule | Statement |
|---|---|
| BR-3 | Languages are found region by region. One language given in the request fixes it; several narrow the choice |
| BR-4 | No segment mixes two languages. A secondary language without a model is left out and listed with `transcribed: false`. Only a medium none of whose languages has a model fails, with `language_unsupported` |
| BR-5 | A medium without speech completes with no segments |
| BR-6 | A full engine makes a job wait without spending an attempt. An engine that lost the medium reads it again |

## UC-3 Follow and read

The requester reads the status and history of a request, lists its requests by status or by `reference`, and reads the result in JSON, WebVTT, SubRip or text.

| Rule | Statement |
|---|---|
| BR-7 | A requester sees only its own requests, unless it has the scope `transcriptions:read_all`. Any other request answers `404` |
| BR-8 | A result exists from completion until `RESULT_RETENTION_HOURS` after it |

## UC-4 Cancel

The requester, or an ordering service, cancels a request. Windows not started are skipped, the audio is released and any result is erased.

| Rule | Statement |
|---|---|
| BR-9 | A cancellation that arrives before its request leaves the request canceled, and the request creates no work when it arrives |

## UC-5 Order and listen on the bus

An ordering service sends `transcribe_media` or `cancel_transcription` and listens to the events. The result travels whole in `transcription_completed`, in ordered parts when it does not fit in `EVENT_MAX_BYTES`.

| Rule | Statement |
|---|---|
| BR-10 | Every event names its request by `uuid` and `reference` and nothing else |
| BR-11 | An event is published if and only if its change was saved |

An order that does not follow its schema is acknowledged and logged, never retried.

## UC-6 Operate

The operator reads the queue, the metrics, the capacity of the engine and the history of any request, and scales the workers and the slots of the engine. The operator also chooses the models the engine runs.

| Rule | Statement |
|---|---|
| BR-12 | A job that runs out of attempts fails its request and raises `notification_generated` |

Results, requests, jobs, messages and metrics are deleted past their retention.

## Related documents

- [Vision](./vision.md) gives the needs these cases answer.
- [Architecture](../design/architecture.md) shows the parts that carry them out.
- [Traceability](../implementation/traceability.md) points each case and rule to its code and tests.
