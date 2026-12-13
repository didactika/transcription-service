---
title: Decisions
summary: The design decisions of the service, each with the alternatives that were considered and the reason for the choice.
order: 30
---

# Decisions

Each row is one decision: what was chosen, what else was considered and why. The identifiers are used in the other technical documents.

DEC-1 to DEC-15 and DEC-21 concern the service as a whole. DEC-16 to DEC-20 concern the models, and rest on the study presented in the Studies section of this documentation.

## The service

| Id | Decision | Alternatives | Why |
|---|---|---|---|
| DEC-1 | A control plane in TypeScript and a separate engine in Python, talking `engine/v1` over HTTP with a token | One Python service with its own queue and API | The control plane follows the standard of every service (queue, outbox, contracts). The engine is only compute, replaceable and scalable on its own |
| DEC-2 | Plan, windows and assembly as separate jobs | One job per medium | A crash repeats at most a window. Windows run in parallel on any worker |
| DEC-3 | Windows cut between regions of speech, decided in the plan | Fixed slices of time | No word is split, and windows are independent |
| DEC-4 | Languages found region by region; segments never mix two | One language per medium | Multilingual media come out right in every language |
| DEC-5 | The engine admits work by budget and answers `429`; the job waits without spending an attempt | The engine queues inside; the job fails and retries | Never out of memory, and a busy engine is not an error |
| DEC-6 | Only the audio is read, from the address, into a cache released at the end | Download whole videos | Less disk, less network, less time |
| DEC-7 | The result travels in `transcription_completed`, in ordered parts above `EVENT_MAX_BYTES`, with the fingerprint of the whole | Events without the result, read by API | Whoever consumes events never needs the API |
| DEC-8 | Messages are plain JSON, measured as JSON against the limit | gzip in `content-encoding` | The messaging library and its consumers read JSON. Parts keep every message under the limit without compressing |
| DEC-9 | The fingerprint is computed on a canonical JSON of the segments | On the JSON as stored | PostgreSQL reorders keys in `jsonb`. A canonical form gives the same fingerprint to every reader |
| DEC-10 | `RequestLedger` is the only place that changes a status, conditional on the status seen, with the history in the same statement | Updates spread through the runners | Cancellations and late jobs never overwrite each other |
| DEC-11 | The same body for the API and the order; `request.uuid` makes both idempotent | Different shapes | One way to ask, whichever the channel |
| DEC-12 | A cancellation before its request leaves a canceled request behind | Ignore it | Orders may come in any order |
| DEC-13 | Each requester sees only its own requests; `transcriptions:read_all` sees all | Everyone sees everything | Requests of others are not leaked, not even their existence |
| DEC-14 | Contracts in `docs/api`, checked by the tests both ways | Contracts generated from decorators | The contract carries examples and prose, and the tests keep it honest |
| DEC-15 | No screen prototypes | Draw them | The service has no user interface. Its interface is its contracts |
| DEC-21 | Messages on the bus may be signed with Ed25519 and carry sensitive fields sealed for their receiver (X25519, HKDF-SHA256, AES-256-GCM), each part optional and off by default, with keys named by their fingerprint; a rejected message is acknowledged and logged, never retried | TLS alone; one shared secret (HMAC) for every service; encrypting whole messages | TLS protects only the way, not the broker and its queues. A shared secret would let any service sign as any other, while public keys limited by type do not. Sealing only the fields that grant access, such as `media.url`, keeps routing and logs readable. Fingerprints let a key be rotated by listing the new one next to the old one. Retrying a rejected message would not make it trustworthy |

*Idempotent* means that doing the same thing twice has the same effect as doing it once.

## The models

The figures of this table come from one study, run on a workstation with an Intel Core i9-14900KF processor and no graphics card, with each model in a container of 20 cores and 8 GB. The word error rate is the share of words written wrong against a human transcript, as the mean of five languages on five-minute recordings of read speech. Speed is hours of audio transcribed per hour of clock, with one transcription on 8 threads.

| Id | Decision | Alternatives | Why |
|---|---|---|---|
| DEC-16 | The engine runs models from a catalogue, through one adapter per family. `ENGINE_MODEL` picks one and `MODELS_FILE` replaces the catalogue | One model built into the engine | Models differ in languages, errors, speed and memory. A deployment picks the one that fits it and adds another without changing the engine. Only the models picked are downloaded and loaded |
| DEC-17 | The default model is Cohere Transcribe 2.0 nano on PyTorch, with the regions given in batches sorted by length | Whisper medium with a beam of 5, one piece at a time; other runtimes for the same model | In the study it had the lowest word error rate, 3.38 % against 8.21 %, at 31.8 hours of audio per hour against 4.5, and skipped no sentence. Sorting the batches raised its speed from 22.3 to 31.8 with the same text. The other runtimes were slower with several transcriptions at once and lose the language or the word times |
| DEC-18 | Cohere Transcribe tells the languages itself. Next to any other main model the engine loads Whisper tiny for that | A larger model to tell languages; a model made only for that | In the study Whisper tiny told the five languages apart on every clip of 10 seconds, as the larger Whisper models did, in 202 ms per clip of 30 seconds against 1507 ms for Whisper medium |
| DEC-19 | Some languages can be sent to a second model (`ENGINE_LANGUAGE_ROUTES`) | One model for every language | A fast main model can be completed with another for the languages it does not know |
| DEC-20 | The audio is not cleaned before it is transcribed | Noise reduction, speech enhancement, separation of voice and music | In the study none of six strategies lowered the errors consistently, and the slowest added 12.6 minutes per hour of audio |

## Related documents

- [Architecture](./architecture.md) shows the result of these decisions.
- [Data](./data.md) shows the tables DEC-9 and DEC-10 refer to.
- [Vision](../requirements/vision.md) gives the qualities these decisions serve.
