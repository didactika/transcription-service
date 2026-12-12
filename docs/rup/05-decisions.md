# Decisions

| Id | Decision | Alternatives | Why |
|---|---|---|---|
| DEC-1 | A control plane in TypeScript and a separate engine in Python, talking `engine/v1` over HTTP with a token | One Python service with its own queue and API | The control plane follows the standard of every service (queue, outbox, contracts); the engine is only compute, replaceable and scalable on its own |
| DEC-2 | Plan, windows and assembly as separate jobs | One job per medium | A crash repeats at most a window; windows run in parallel on any worker |
| DEC-3 | Windows cut between regions of speech, decided in the plan | Fixed slices of time | No word is split, and windows are independent |
| DEC-4 | Languages found region by region; segments never mix two | One language per medium | Multilingual media come out right in every language |
| DEC-5 | The engine admits work by budget and answers `429`; the job waits without spending an attempt | The engine queues inside; the job fails and retries | Never out of memory, and a busy engine is not an error |
| DEC-6 | Only the audio is read, from the address, into a cache released at the end | Download whole videos | Less disk, less network, less time |
| DEC-7 | The result travels in `transcription_completed`, in ordered parts above `EVENT_MAX_BYTES`, with the fingerprint of the whole | Events without the result, read by API | Whoever consumes events never needs the API |
| DEC-8 | Messages are plain JSON, measured as JSON against the limit | gzip in `content-encoding` | The messaging library and its consumers read JSON; parts keep every message under the limit without compressing |
| DEC-9 | The fingerprint is computed on a canonical JSON of the segments | On the JSON as stored | PostgreSQL reorders keys in `jsonb`; a canonical form gives the same fingerprint to every reader |
| DEC-10 | `RequestLedger` is the only place that changes a status, conditional on the status seen, with the history in the same statement | Updates spread through the runners | Cancellations and late jobs never overwrite each other |
| DEC-11 | Same body for the API and the order; `request.uuid` makes both idempotent | Different shapes | One way to ask, whichever the channel |
| DEC-12 | A cancellation before its request leaves a canceled request behind | Ignore it | Orders may come in any order |
| DEC-13 | Each requester sees only its own requests; `transcriptions:read_all` sees all | Everyone sees everything | Requests of others are not leaked, not even their existence |
| DEC-14 | Contracts in `docs/api`, checked by the tests both ways | Contracts generated from decorators | The contract carries examples and prose, and the tests keep it honest |
| DEC-15 | No screen prototypes | Draw them | The service has no user interface; its interface is its contracts |
