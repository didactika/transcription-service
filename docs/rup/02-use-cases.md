# Use cases

| Actor | Who |
|---|---|
| Requester | An application or a person with a service key or a token |
| Ordering service | A service that sends orders on the message bus and listens to the events |
| Operator | Whoever runs the service |

## UC-1 Ask for a transcription

The requester gives the address of a medium and, optionally, its own `request.uuid`, a
`reference`, a priority, the languages expected and the shape of the segments. The
service checks the address, stores the request and queues its plan.

- A repeated `request.uuid` creates no new work (**BR-1**).
- An address that is not HTTPS, has credentials, points to a private network or to a host
  outside `MEDIA_ALLOWED_HOSTS` is refused (**BR-2**).

## UC-2 Transcribe a medium

The worker has the engine read the audio, find the speech and its languages, cuts the
speech into windows between regions, transcribes the windows in parallel and assembles
the segments.

- Languages are found region by region; one language given fixes it, several narrow the
  choice (**BR-3**).
- No segment mixes two languages; a secondary language without a model is left out and
  listed with `transcribed: false`; only a medium none of whose languages has a model
  fails with `language_unsupported` (**BR-4**).
- A medium without speech completes with no segments (**BR-5**).
- A full engine makes a job wait without spending an attempt; an engine that lost the
  medium reads it again (**BR-6**).

## UC-3 Follow and read

The requester reads the status and history of a request, lists its requests by status or
by `reference`, and reads the result in JSON, WebVTT, SubRip or text.

- A requester sees only its own requests, unless it has `transcriptions:read_all`; any
  other answers `404` (**BR-7**).
- A result exists from completion until `RESULT_RETENTION_HOURS` after it (**BR-8**).

## UC-4 Cancel

The requester, or an ordering service, cancels a request. Windows not started are
skipped, the audio is released, any result is erased.

- A cancellation that arrives before its request leaves the request canceled, and the
  request creates no work when it arrives (**BR-9**).

## UC-5 Order and listen on the bus

An ordering service sends `transcribe_media` or `cancel_transcription` and listens to the
events. The result travels whole in `transcription_completed`, in ordered parts when it
does not fit in `EVENT_MAX_BYTES`.

- Every event names its request by `uuid` and `reference` and nothing else (**BR-10**).
- An event is published if and only if its change was saved (**BR-11**).
- An order that does not follow its schema is acknowledged and logged, never retried.

## UC-6 Operate

The operator reads the queue, the metrics, the capacity of the engine and the history of
any request, and scales workers and engine slots.

- A job that runs out of attempts fails its request and raises `notification_generated`
  (**BR-12**).
- Results, requests, jobs, messages and metrics are deleted past their retention.
