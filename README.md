# transcription-service

Speech to text for any audio or video at an address, as fast as the machine allows, in
every language its models cover, and without falling over.

A request names a medium by an HTTPS address. The service has its speech engine read
only the audio, find where there is speech and in which language, cut the speech into
windows of about ten minutes between silences, transcribe the windows in parallel, each
region with the model of its language, and join the words into subtitle segments that
never mix two languages. The result is read through the API as JSON, WebVTT, SubRip or
plain text, and travels whole in an event on the message bus.

| What | How |
|---|---|
| Asking | `POST /v1/transcriptions` or the order `transcribe_media` on the bus, with the same body. A repeated `request.uuid` creates no new work |
| Languages | Found region by region; a medium may hold several. Each region goes to the model of its language; a secondary language without a model is left out, not fatal |
| Speed | Windows run in parallel on any number of workers; the engine admits work by memory and slots and answers `429` when full, which costs a job no attempt |
| Not falling over | Every step is a job on a PostgreSQL queue that survives restarts: a crash repeats at most the windows that were running |
| Results | JSON with timed words on demand, WebVTT, SubRip and text; `transcription_completed` carries the segments, in ordered parts when they do not fit in one event |
| Security | Service keys or JWTs with scopes; media addresses checked against an allow list, private networks refused; the engine has no public port and asks for a token |

Version **1.0.0**. Licence: [Apache-2.0](LICENSE).

## Contents

- [How it works](#how-it-works)
- [Quick start with Docker Compose](#quick-start-with-docker-compose)
- [Kubernetes](#kubernetes)
- [Configuration](#configuration)
- [Access: keys and tokens](#access-keys-and-tokens)
- [Orders and events](#orders-and-events)
- [The speech engine](#the-speech-engine)
- [Development](#development)
- [Documentation](#documentation)

## How it works

```text
requester ──POST /v1/transcriptions or order transcribe_media──► api / subscriber ──► request + TRANSCRIPTION_PLAN
worker ──TRANSCRIPTION_PLAN──► engine: read the audio, find the speech and its languages
       ──► one TRANSCRIPTION_WINDOW per ten minutes of speech             ──► language_detected
worker ──TRANSCRIPTION_WINDOW (in parallel)──► engine: transcribe its regions ──► transcription_started
worker ──TRANSCRIPTION_ASSEMBLY──► segments, fingerprint, result          ──► transcription_completed
worker ──MEDIA_RELEASE──► engine: delete the cached audio
```

A request goes through `queued`, `awaiting_media` (an order without its address),
`preparing`, `prepared`, `transcribing` and `assembling`, and ends `completed`, `rejected`
(only the requester can fix it), `failed` (the service could not finish it) or `canceled`;
`GET /v1/transcriptions/{uuid}` shows every step with its time, and `stage` and `waiting_for`
say what it is doing or waiting for now. A medium without speech completes with no segments.
The slots of the engine are shared fairly between the requests with windows, and as many
media as slots are kept prepared ahead of them.

It runs as four processes of one image, plus the engine:

| Process | Entry point | What it does |
|---|---|---|
| `api` | `dist/main.api.js` | The HTTP API v1. Stateless; run as many as you need |
| `worker` | `dist/main.worker.js` | Plans, windows, assemblies, releases and retention. Several can run together |
| `subscriber` | `dist/main.subscriber.js` | Takes the orders from the bus. Not needed when everything is asked through the API |
| `publisher` | `dist/main.publisher.js` | Sends the events of the outbox to RabbitMQ. Not needed with `EVENTS_ENABLED=false` |
| engine | `engine/` (own image) | Reads audio with ffmpeg, finds speech, identifies languages and transcribes, within a memory budget |

Plus a migration image (`<version>-migrate`) that applies the database migrations.

## Quick start with Docker Compose

```bash
cd etc/compose
cp transcription-service.env.example transcription-service.env
cp engine.env.example engine.env
mkdir -p secrets
openssl rand -hex 32 > secrets/engine-token
docker compose run --rm --no-deps --entrypoint node api dist/main.keys.js \
  --id admin --scopes transcriptions:read,transcriptions:write,operations:read
# paste the printed entry into secrets/keys.json as {"keys": [ ... ]} and keep the key
POSTGRES_PASSWORD=change-me docker compose up -d
```

Set `MEDIA_ALLOWED_HOSTS` in both files to the hosts your media come from. Then, with
the key printed above:

```bash
curl -H "authorization: Bearer svk_admin.…" -H "content-type: application/json" \
  -d '{"media":{"url":"https://media.example.org/lesson.mp4"}}' http://localhost:3000/v1/transcriptions
curl -H "authorization: Bearer svk_admin.…" "http://localhost:3000/v1/transcriptions/<uuid>/result?format=vtt"
```

The engine downloads the weights of its model, at the exact revision of its catalogue,
the first time it starts, into the `models` volume. Add `--profile events` to start
RabbitMQ, the subscriber and the publisher.

## Kubernetes

`etc/kubernetes/base` holds the deployments of the four processes and the engine, the
migration job, the engine service, a claim for the models, a pod disruption budget and
network policies: only the API takes traffic, only the API and the workers reach the
engine, and nothing reaches the worker, subscriber or publisher. Every container runs
with a read-only root file system, no capabilities and a non-root user.
`etc/kubernetes/overlays/example` shows an overlay with the three secrets the base
expects: `transcription-service-env` (`DATABASE_URL`, `RABBITMQ_URL`),
`transcription-service-keys` (`keys.json`) and `transcription-service-engine` (`token`).

```bash
kubectl apply -k etc/kubernetes/overlays/example
```

Run the migration job before rolling out a new version. Give the engine the cores and
memory it should use: it measures its container and plans its slots from them.

## Configuration

Every variable is validated at start-up, per process: a process fails at once, listing
every problem, and never asks for what it does not use. `.env.example` lists them all.

| Variable | Default | What |
|---|---|---|
| `DATABASE_URL` | | PostgreSQL. Or `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USERNAME`, `DB_PASSWORD` |
| `PUBLIC_BASE_URL` | | Address clients reach the service at |
| `APP_PORT` | `3000` | Port of the API |
| `RATE_LIMIT_PER_MINUTE` | `600` | Requests a minute per identity, and failed authentications a minute per address |
| `AUTH_KEYS_FILE` | | File of service keys; read again when it changes |
| `AUTH_JWT_ISSUER`, `AUTH_JWT_AUDIENCE`, `AUTH_JWT_JWKS_URL` or `AUTH_JWT_PUBLIC_KEY_FILE` | | Trusted issuer of tokens |
| `ENGINE_URL` | `http://engine:8090` | Where the engine is |
| `ENGINE_TOKEN_FILE` or `ENGINE_TOKEN` | | The token shared with the engine, at least 32 characters |
| `ENGINE_TIMEOUT_MS` | 30 minutes | Longest wait without a byte from the engine in one call |
| `ENGINE_CALL_DEADLINE_MS` | 2 hours | Longest time of one call to the engine; past it the call is closed and the engine stops its work |
| `ENGINE_UNAVAILABLE_GRACE_MS` | `300000` | How long a job waits for an engine that does not answer before an alert is raised; jobs keep waiting without spending attempts |
| `ENGINE_CAPACITY_REFRESH_MS` | `60000` | How often the slots of the engine are read again |
| `ENGINE_BUSY_RETRY_MS` | `2000` | Wait when the engine is full and does not say how long |
| `MEDIA_ALLOWED_HOSTS` | any public host | Hosts that may hand a medium over, comma-separated: the host of the address in a request, not the storage it redirects to |
| `ALLOW_PRIVATE_NETWORKS` | `false` | Accept HTTP and private addresses; tests and closed networks only |
| `WINDOW_SECONDS` | `600` | Length of a window of work |
| `SEGMENT_MAX_CHARS`, `SEGMENT_MAX_SECONDS` | `84`, `6` | Default shape of a segment |
| `RESULT_RETENTION_HOURS` | `168` | How long a result is kept |
| `WORKER_CONCURRENCY` | `0` | Windows at once per worker at most; `0` follows the slots of the engine, read from it |
| `WORKER_PLAN_CONCURRENCY` | `2` | Plans at once per worker, never more than the downloads of the engine |
| `WORKER_PIPELINE_REQUESTS` | `0` | Requests in the pipeline at most, from the API or orders; `0`: the slots plus the prepared reserve |
| `WORKER_PREPARED_RESERVE` | `0` | Requests kept asked for their medium, being prepared or prepared ahead of the slots; `0`: the slots |
| `WORKER_WINDOWS_PER_REQUEST` | `0` | Windows of one request at once at most; `0`: a fair share of the slots between requests |
| `MEDIA_REQUEST_TIMEOUT_MS`, `MEDIA_REQUEST_ATTEMPTS` | `600000`, `3` | How long a medium asked for with `media_requested` is waited for, and how many times it is asked |
| `WORKER_MAX_ATTEMPTS` | `10` | Attempts of a job before it fails its request |
| `RETENTION_*` | | How long each kind of record is kept; `RETENTION_REQUEST_DAYS` for finished requests, `RETENTION_TOMBSTONE_DAYS` (365) for the tombstone that refuses their `request.uuid` again |
| `EVENTS_ENABLED` | `true` | Write events to the outbox |
| `EVENT_NAMESPACE` | `transcription` | Prefix of the routing keys of orders and events |
| `EVENT_MAX_BYTES` | 1 MiB | Largest event; a larger result goes in ordered parts |
| `RABBITMQ_URL`, `EVENT_EXCHANGE` | `events` | Broker and topic exchange |
| `EVENT_SIGNING_KEY_FILE`, `EVENT_SIGNATURE_CHECK`, `EVENT_TRUSTED_KEYS_FILE` | none, `off`, none | Sign the messages of the service and check those it takes ([Securing the messages](#securing-the-messages)) |
| `EVENT_ENCRYPTION_KEY_FILE`, `EVENT_ENCRYPTION_CHECK`, `EVENT_RECIPIENT_KEYS_FILE` | none, `off`, none | Open the fields sealed for this service, and seal sensitive fields for their receivers |
| `ORDER_QUEUE` | `transcription.orders` | Queue of the subscriber |
| `ORDER_RETRY_QUEUE` | `<ORDER_QUEUE>.retry` | Queue where an order waits before it is tried again |
| `ORDER_DEAD_LETTER_QUEUE` | `<ORDER_QUEUE>.dead` | Queue of the orders that ran out of attempts; it can be shared with other services |
| `ORDER_PREFETCH`, `ORDER_MAX_ATTEMPTS`, `ORDER_RETRY_DELAY_MS` | `16`, `5`, `10000` | How the subscriber reads and retries |

The engine reads its own variables; see [The speech engine](#the-speech-engine).

## Access: keys and tokens

Every route needs `Authorization: Bearer <credential>` except the health routes.

A **service key** is created with `node dist/main.keys.js --id <id> --scopes <scopes>
[--expires <date>]`. It prints the key once and the entry for `AUTH_KEYS_FILE`, which
holds only its Argon2id fingerprint. Editing the file adds, rotates or revokes keys
without a restart. A **token** is a JWT of the issuer you configure, with the scopes in
`scope`.

| Scope | Allows |
|---|---|
| `transcriptions:read` | Read the own transcriptions, their results and the languages |
| `transcriptions:write` | Ask for and cancel transcriptions |
| `transcriptions:read_all` | Read the transcriptions of every requester, also those asked for by orders; not cancel them |
| `operations:read` | Queue, metrics and the capacity of the engine |

A transcription of another requester answers `404`, as if it did not exist.

## Orders and events

The service takes two orders and publishes six events on the topic exchange
`EVENT_EXCHANGE`, each with the routing key `<EVENT_NAMESPACE>.<name>`. Every message has
`uuid` and `fired_at`, and every event names its request by `request.uuid` and
`request.reference`, nothing else. `docs/api/asyncapi.yaml` describes them all.

| Message | Kind | When |
|---|---|---|
| `transcribe_media` | order | Someone wants a medium transcribed |
| `provide_media` | order | The requester gives the address of a medium it was asked for |
| `cancel_transcription` | order | Someone no longer wants it, or wants what is left of it erased |
| `media_requested` | event | A request ordered without `media.url` reached its turn; its requester answers with `provide_media` |
| `language_detected` | event | The plan found the languages of the speech |
| `transcription_started` | event | The first window started |
| `transcription_completed` | event | Done: the segments, their fingerprint, in ordered parts when needed |
| `transcription_failed` | event | The request cannot be completed, with a stable `reason_code` |
| `transcription_canceled` | event | A cancellation was applied |
| `notification_generated` | event | A background job ended in FAILED |

Orders may arrive in any order: a cancellation before its request leaves the request
canceled. Whoever consumes `transcription_completed` joins the parts by `part.index` and
checks the joined list against `sha256`, computed on the canonical JSON of the segments
(keys `start_ms`, `end_ms`, `text`, `language`, in that order, no spaces).

### Securing the messages

Every layer is optional and off by default; each one is turned on by itself.

| Layer | How | Off |
|---|---|---|
| TLS to the broker | `RABBITMQ_URL=amqps://…`; `NODE_EXTRA_CA_CERTS` for a private certificate authority | `amqp://` |
| Sign what the service publishes | `EVENT_SIGNING_KEY_FILE`: an Ed25519 private key in PEM; the signature travels in the headers `x-signature-key` and `x-signature` | leave it empty |
| Check what the service takes | `EVENT_SIGNATURE_CHECK=verify` rejects wrong signatures and unknown keys and takes unsigned messages; `require` also rejects unsigned ones. `EVENT_TRUSTED_KEYS_FILE` lists the trusted public keys, each optionally limited to some message types | `off` |
| Seal sensitive fields | `EVENT_RECIPIENT_KEYS_FILE` lists the X25519 public key of each receiver by namespace; a sensitive field is sealed for its receiver when its key is there | leave it empty |
| Open sealed fields | `EVENT_ENCRYPTION_KEY_FILE`: one or more X25519 private keys in PEM. `EVENT_ENCRYPTION_CHECK=require` rejects a message whose expected sealed fields came in clear | `off` |

The sensitive field this service takes is `media.url` of `transcribe_media`: an address that grants access to a file. A requester seals it when it has the key of this service; with `EVENT_ENCRYPTION_CHECK=require` an order whose address comes in clear is rejected. The API is not affected: it is protected by HTTPS and its keys.

`node dist/main.keys.js --event-keys --namespace <EVENT_NAMESPACE>` prints both private keys
and the entries the other services add to their files. The signing key may sign the events
of its namespace; a service that sends orders to others lists every type with `--types`
(for example `--types example-requester.*,transcription.transcribe_media`). Keys are named by their fingerprint,
so a key is rotated by listing the new one next to the old one and restarting. A rejected
message is acknowledged and logged, never retried. On RabbitMQ, give every service its own
user, with write permission on the exchange and read permission only on its own queues.

## The speech engine

`engine/` holds the engine, in Python, with its own image and tests. It has no public
port and answers only the control plane, with the token. It never downloads anything
while it works: the weights are fetched at start-up at an exact revision.

| Variable | Default | What |
|---|---|---|
| `ENGINE_PORT` | `8090` | Port of `engine/v1` |
| `ENGINE_TOKEN_FILE` or `ENGINE_TOKEN` | | The shared token |
| `ENGINE_MODEL` | `cohere-transcribe-2.0-nano` | The main model, by its name in the table below; `fake` answers without weights, for tests |
| `ENGINE_LANGUAGE_MODEL` | see below | The model that tells the language of each stretch of speech |
| `ENGINE_LANGUAGE_ROUTES` | | Languages sent to another model: `ru=whisper-large-v3-turbo,uk=whisper-large-v3-turbo` |
| `MODELS_FILE`, `MODEL_DIR` | built-in, `/models` | A catalogue of your own models, and where the weights live |
| `MEDIA_ALLOWED_HOSTS`, `ALLOW_PRIVATE_NETWORKS` | any public host, `false` | The same checks, again, when the audio is read |
| `MEDIA_MAX_BYTES`, `MAX_MEDIA_SECONDS`, `MEDIA_TIMEOUT_SECONDS` | 20 GiB, 12 h, 1 h | Limits of one medium |
| `MEDIA_TIMEOUT_PER_SECOND`, `MEDIA_TIMEOUT_MARGIN_SECONDS` | `0.25`, `120` | A download may take this per second of media plus the margin, never more than `MEDIA_TIMEOUT_SECONDS` |
| `ENGINE_MEMORY_SHARE` | `0.9` | Part of the memory of the container used as budget; the memory figures of the models are measured peaks |
| `ENGINE_PREPARE_SLOTS`, `ENGINE_DOWNLOADS` | `1`, as many as slots | Media analysed and downloaded at once, apart from the slots that transcribe; each download is one ffmpeg on one thread |
| `ENGINE_ANALYSIS_THREADS` | `2` | Threads of each analysis lane, which identifies languages; the lanes together take at most a quarter of the cores |
| `ENGINE_SLOTS`, `ENGINE_THREADS_PER_SLOT`, `ENGINE_BATCH_SIZE` | measured | Set by hand what the engine otherwise plans from its cores, its memory and the models it loads; the plan keeps slots × threads + analysis threads + downloads within the cores; threads per slot set by hand only leave room for the analysis threads, and are cut when they do not fit |
| `LANGUAGE_CANDIDATES` | every language the engine can tell and transcribe | Languages to choose among when a request states none, such as `es,en,fr,pt,it` |
| `LANGUAGE_SAMPLE_SECONDS` | `10` | Seconds of each stretch of speech heard to tell its language |
| `LANGUAGE_MIN_SPAN_SECONDS` | `4` | A shorter stretch takes the language around it |
| `REGION_MAX_SECONDS` | `28` | Longest piece of speech given to a model in one go; a request through the API may set its own with `options.region_max_seconds` |
| `ENGINE_LOOP_REPEATS` | `10` | Fewest consecutive repetitions of a word, or of a group of up to four words, taken for a repetition loop of the model: the piece is decoded again in two parts, and a loop that comes back is left out of the result and listed in its `review`. `0` turns the search off |
| `ENGINE_CACHE_DIR`, `ENGINE_CACHE_TTL_SECONDS` | `/tmp/speech-engine`, 6 h | Audio cache; anything older is deleted even if never released |

### Models

`ENGINE_MODEL` picks the model that transcribes. Only the models picked are downloaded
and loaded, and the engine plans how much work it takes at once from the memory they need.

| `ENGINE_MODEL` | Model | Languages | Word error rate | Speed | Memory of the weights |
|---|---|---|---|---|---|
| `cohere-transcribe-2.0-nano` (default) | Cohere Transcribe 2.0 nano | 14 | 3.4 % | 32× | 2.0 GiB |
| `rumble-2-flash` | Rumble 2 Flash | 45 | 4.1 % | 11× | 2.5 GiB |
| `whisper-large-v3-turbo` | Whisper large-v3 turbo | 99 | 4.4 % | 10× | 1.8 GiB |
| `whisper-large-v3` | Whisper large-v3 | 99 | 4.5 % | 6× | 4.3 GiB |
| `whisper-medium` | Whisper medium | 99 | 5.0 % | 10× | 1.8 GiB |
| `whisper-small` | Whisper small | 99 | 9.1 % | 14× | 0.9 GiB |
| `whisper-base`, `whisper-tiny` | Whisper base and tiny | 99 | not measured | faster still | 0.4 and 0.2 GiB |
| `parakeet-tdt-0.6b-v3` | NVIDIA Parakeet TDT 0.6B v3 | 25 European | 4.7 % | 20× | 2.8 GiB |
| `parakeet-tdt-0.6b-v3-int8` | The same with 8-bit weights | 25 European | 5.7 % | 28× | 2.0 GiB |
| `canary-1b-v2-int8` | NVIDIA Canary 1B v2, 8-bit weights | 25 European | 5.1 % | 8× | 2.3 GiB |

The word error rate is the share of words written wrong on recordings of read speech
with a transcript written by a person, five minutes in each of English, Spanish, French,
Italian and Portuguese; the speed is hours of audio per hour of work, one transcription
with 8 threads and no graphics card. Both come from
the study in [docs](docs/en/studies/speech-models.md), which also explains why other
models were left out. The 14 languages of Cohere Transcribe are Arabic, Chinese, Dutch,
English, French, German, Greek, Italian, Japanese, Korean, Polish, Portuguese, Spanish
and Vietnamese.

Every model of the table was also run inside this engine with real weights, from the
audio to the timed words, on 8 cores with one transcription at a time: Cohere Transcribe
went through 36 minutes of audio at 23× including language identification, Whisper
large-v3 turbo at 12×, Parakeet at 18× to 22×, Rumble 2 Flash at 16×. The figures of
every model are in [Check inside the engine](docs/en/studies/engine-validation.md).

Rumble 2 Flash writes the text without the time of each word, so the engine spreads the
words of each stretch of speech over it by their length; every other model times its
words.

A medium may hold several languages, so before transcribing the engine tells the
language of each stretch of speech. Cohere Transcribe does that itself. Next to any
other main model the engine also loads Whisper tiny for it (about 0.5 GiB more), which
tells languages apart as well as the larger Whisper models in a fraction of their
time; `ENGINE_LANGUAGE_MODEL` names another model for the job.

`ENGINE_LANGUAGE_ROUTES` sends some languages to a second model, for example a fast
main model and Whisper for the languages it does not know:

```bash
ENGINE_MODEL=parakeet-tdt-0.6b-v3-int8
ENGINE_LANGUAGE_ROUTES=ja=whisper-large-v3-turbo,zh=whisper-large-v3-turbo
```

`GET /v1/languages` lists the languages the service transcribes with the model of each,
and `GET /v1/operations/engine` the models loaded. A model that is not in the table
goes in a catalogue file (`MODELS_FILE`) with the same fields as
`engine/speech_engine/library.py`: its adapter (`cohere`, `whisper` for any model in
the CTranslate2 format of faster-whisper, `onnx-asr` for the ONNX models that library
runs, `prompted` for models asked in words such as Rumble), its repository and exact revision on Hugging Face, its languages and its memory.

## Development

```bash
npm ci
docker compose -f tests/compose.yaml up -d   # PostgreSQL and RabbitMQ
npm run lint && npm run typecheck
node tools/validate-contracts.mjs
node tools/build-postman.mjs --check         # the Postman collection matches the OpenAPI document
npx vitest run                               # unit, integration and contract tests
docker build --target test -t speech-engine:test engine && docker run --rm speech-engine:test
```

The tests of the control plane talk to a stand-in for the engine with the same interface
(`tests/support/fake-engine.ts`); the tests of the engine run ffmpeg on generated audio
with a model without weights. On Windows run vitest from PowerShell: from Git Bash it
can load itself twice because of how the drive letter is written.

`node tools/build-postman.mjs` writes the Postman collection
(`docs/_assets/postman/`) again from `docs/api/openapi.yaml`; run it after any change
to the contract.

The code follows one folder per feature under `src/modules`, one class per file, TSDoc on
every class and public member, and Zod at every edge. See [CONTRIBUTING.md](CONTRIBUTING.md).

## Documentation

The full documentation is published on the Didactika documentation site, in English
and Spanish, from `docs/en` and `docs/es`:

- [Getting started](docs/en/getting-started/overview.md): what the service does,
  installation and a first request.
- [Concepts](docs/en/concepts/how-it-works.md) and [guides](docs/en/guides/transcribe-a-medium.md):
  asking, following, reading results, canceling, orders, models, deployment and operation.
- [Postman](docs/en/guides/postman.md): the collection in
  `docs/_assets/postman/`, built from the OpenAPI document.
- [Reference](docs/en/reference/api.md): API, events, errors, models and every
  environment variable.
- [Studies](docs/en/studies/overview.md): every speech model, batching and language
  identification measurement behind the defaults.
- [Technical documentation](docs/en/technical/README.md): the RUP model of the service
  (domain, requirements, analysis, design and implementation), one card per use case.
- [OpenAPI](docs/api/openapi.yaml) and [AsyncAPI](docs/api/asyncapi.yaml): the contracts,
  with examples; the tests check the service against both.
- [Changelog](CHANGELOG.md).
