---
title: Environment variables
summary: Every variable of the four processes of the control plane, of the engine and of the Compose file, with its default, who reads it, the values it accepts and when to change it.
order: 10
---

The service is configured only through environment variables. This page lists all of them.

How to read the tables:

- **Read by** names the processes that use the variable: `api`, `worker`, `subscriber`, `publisher`, or the engine. A process never asks for a variable it does not use.
- **Default** is the value used when the variable is not set. An empty value counts as not set. "None" means there is no default; "required" means the process does not start without it.
- Every process checks its variables when it starts. With a missing or wrong value it stops at once and lists every problem.
- Variables of the control plane and of the engine are separate: the engine has its own image and its own environment. Three names exist on both sides and must agree: `ENGINE_TOKEN` or `ENGINE_TOKEN_FILE`, `MEDIA_ALLOWED_HOSTS` and `ALLOW_PRIVATE_NETWORKS`.

In the Compose setup the control plane reads `transcription-service.env` and the engine reads `engine.env`. In Kubernetes they come from the config maps `transcription-service-config` and `transcription-service-engine-config` and from the secrets.

## Control plane

### Service

| Variable | Default | Read by | Values | What it does |
|---|---|---|---|---|
| `SERVICE_NAME` | `transcription-service` | All | Text | The name of the service. It changes no behaviour in this version |
| `SERVICE_ENVIRONMENT` | `production` | All | `development`, `test`, `production` | The kind of environment. It sets the default log level, and outside `production` the processes also read a `.env` file. Leave it at `production` in any deployment |
| `SERVICE_LOG_LEVEL` | `INFO` in production, `DEBUG` otherwise | All | `ERROR`, `WARN`, `INFO`, `DEBUG`, `VERBOSE`, `NONE` | How much each process writes to its log. Raise it to `DEBUG` to investigate a problem |

Each process sets `RUNTIME_NAME` by itself when it starts; do not set it. The image sets `NODE_ENV=production`.

### Database

| Variable | Default | Read by | Values | What it does |
|---|---|---|---|---|
| `DATABASE_URL` | Built from the `DB_*` variables | All | An address starting with `postgres://` or `postgresql://` | The PostgreSQL database of the service. Set it, or set the `DB_*` variables below |
| `DB_HOST` | `localhost` | All | Host name | Host of the database, used only when `DATABASE_URL` is not set |
| `DB_PORT` | `5432` | All | Port | Port of the database, used only when `DATABASE_URL` is not set |
| `DB_NAME` | `transcription` | All | Text | Name of the database, used only when `DATABASE_URL` is not set |
| `DB_USERNAME` | `postgres` | All | Text | User, used only when `DATABASE_URL` is not set |
| `DB_PASSWORD` | `postgres` | All | Text | Password, used only when `DATABASE_URL` is not set. Always change it |
| `DB_CONNECTION_LIMIT` | `10` | All | Whole number | Connections the pool of each process opens at most, also with `DATABASE_URL`; without the variable, `connection_limit` of the address, then 10. Raise it for a worker with a high `WORKER_CONCURRENCY`. See [Queue and database performance](page:guides/queue-performance) |
| `DB_POOL_TIMEOUT` | `20` | All | Seconds | How long a query waits for a free connection of the pool before it fails, also with `DATABASE_URL`; without the variable, `pool_timeout` of the address, then 20 |
| `DB_PGBOUNCER` | Not set | All | `true` | Set it to `true` when `DB_HOST` is a PgBouncer in transaction mode (with `DATABASE_URL`, add `pgbouncer=true` to it). Every connection then opens without `jit=off`, which PgBouncer refuses as a startup option: turn JIT off for the role instead (`ALTER ROLE ... SET jit = off`) |
| `DB_TRANSACTION_MAX_WAIT_MS` | `30000` | All | Whole number, at least 1 | Longest wait to start a database transaction |
| `DB_TRANSACTION_TIMEOUT_MS` | `300000` | All | Whole number, at least 1 | Longest duration of a database transaction |

### API

| Variable | Default | Read by | Values | What it does |
|---|---|---|---|---|
| `PUBLIC_BASE_URL` | Required | `api` | An `http://` or `https://` address | The address clients reach the service at. It is used to build the `type` of every error. Set it to the public address |
| `APP_PORT` | `3000` | `api` | 1 to 65535 | Port the API listens on |
| `RATE_LIMIT_PER_MINUTE` | `600` | `api` | Whole number, at least 1 | Requests per minute allowed to one identity, and failed authentications per minute allowed to one address; an address past it is refused before any credential is checked. Above it the API answers `429 rate_limited` |
| `BODY_LIMIT_BYTES` | `16777216` | `api` | Whole number, at least 1024 | Largest request body, 16 MiB by default. Request bodies of this service are small; there is rarely a reason to change it |
| `TRUST_PROXY` | `false` | `api` | `true`, `false` | Read the address of the client from the headers a reverse proxy adds. Set it to `true` only when the API is behind a proxy you control; otherwise callers could forge their address |
| `CORS_ORIGINS` | Empty | `api` | Origins separated by commas | Web origins whose pages may call the API from a browser. Empty keeps that access off |
| `EXTENSION_MODULES` | Empty | `api` | Names separated by commas | Extension modules to load from `src/modules/extensions/<name>/`. The service ships none; leave it empty unless you built your own |
| `CONTRACTS_DIR` | `docs/api` | `api` | A directory | Where `openapi.yaml` and `asyncapi.yaml` are read from to serve them at `/v1/openapi.*` and `/v1/asyncapi.*`. The image carries them at the default place |

### Access

| Variable | Default | Read by | Values | What it does |
|---|---|---|---|---|
| `AUTH_KEYS_FILE` | None | `api` | Path of a file | The JSON file of service keys. At least this or `AUTH_JWT_ISSUER` must be set |
| `AUTH_KEYS_RELOAD_SECONDS` | `30` | `api` | Whole number, at least 1 | How often, at most, the keys file is checked for changes. A lower value makes a revoked key stop sooner |
| `AUTH_JWT_ISSUER` | None | `api` | Text | The issuer of the tokens accepted, compared with the `iss` claim. Setting it switches tokens on |
| `AUTH_JWT_AUDIENCE` | None | `api` | Text | The audience the tokens must name, compared with `aud`. Required with `AUTH_JWT_ISSUER` |
| `AUTH_JWT_JWKS_URL` | None | `api` | An `http://` or `https://` address | Where the issuer publishes its public keys. This or `AUTH_JWT_PUBLIC_KEY_FILE` is required with `AUTH_JWT_ISSUER` |
| `AUTH_JWT_PUBLIC_KEY_FILE` | None | `api` | Path of a file | A file with the public key of the issuer, as JWKS or PEM. Use it when the service cannot reach the issuer |
| `AUTH_JWT_ALGORITHMS` | `RS256,PS256,ES256,EdDSA` | `api` | Names separated by commas | Signature algorithms accepted. Narrow it to the one your issuer uses |
| `AUTH_JWT_SCOPE_CLAIM` | `scope` | `api` | Text | Name of the claim that carries the scopes. Change it when your issuer uses another name |

### Engine connection

| Variable | Default | Read by | Values | What it does |
|---|---|---|---|---|
| `ENGINE_URL` | `http://engine:8090` | `api`, `worker` | An `http://` or `https://` address | Where the engine is |
| `ENGINE_TOKEN_FILE` | None | `api`, `worker` | Path of a file | File with the token shared with the engine, at least 32 characters. It wins over `ENGINE_TOKEN`. One of the two is required |
| `ENGINE_TOKEN` | None | `api`, `worker` | Text, at least 32 characters | The token itself. Prefer the file, which keeps the secret out of the environment |
| `ENGINE_TIMEOUT_MS` | `1800000` | `api`, `worker` | Whole number, at least 1000 | Longest time a call to the engine may go without a byte, 30 minutes by default. Raise it only for very long media read from slow hosts |
| `ENGINE_CALL_DEADLINE_MS` | `7200000` | `api`, `worker` | Whole number, at least 1000 | Longest time of one call to the engine in all, two hours by default, besides `ENGINE_TIMEOUT_MS`. Past it the connection is closed and the engine stops working on the call |
| `ENGINE_UNAVAILABLE_GRACE_MS` | `300000` | `api`, `worker` | Whole number, 0 or more | How long a job may find the engine not answering (no connection, or 502, 503, 504) before `notification_generated` (`engine_unavailable`) alerts the operators. The jobs wait without spending attempts as long as the engine is away, up to the six hours the worker allows any wait; then the request fails with `engine_unavailable`. `0` alerts at once |
| `ENGINE_CAPACITY_REFRESH_MS` | `60000` | `api`, `worker` | Whole number, at least 1000 | How often the slots of the engine are read again; the worker never sends it more calls at once |
| `ENGINE_BUSY_RETRY_MS` | `2000` | `api`, `worker` | Whole number, at least 100 | How long a job waits when the engine is full and does not say for how long |

### Media and transcription

| Variable | Default | Read by | Values | What it does |
|---|---|---|---|---|
| `MEDIA_ALLOWED_HOSTS` | Empty | `api`, `worker`, `subscriber` | Hosts separated by commas | Hosts a medium may come from. Empty allows any public host. Set it to the hosts of your media, with the same value in the engine |
| `ALLOW_PRIVATE_NETWORKS` | `false` | `api`, `worker`, `subscriber` | `true`, `false` | Accept HTTP and private addresses. Only for tests and closed networks |
| `WINDOW_SECONDS` | `600` | `api`, `worker`, `subscriber` | 30 to 3600 | Length of a window of work. Lower it so that less is repeated after a crash; raise it for fewer calls to the engine |
| `SEGMENT_MAX_CHARS` | `84` | `api`, `worker`, `subscriber` | 10 to 1000 | Longest segment in characters, for requests that do not say |
| `SEGMENT_MAX_SECONDS` | `6` | `api`, `worker`, `subscriber` | 1 to 60 | Longest segment in seconds, for requests that do not say |
| `RESULT_RETENTION_HOURS` | `168` | `api`, `worker`, `subscriber` | Whole number, at least 1 | Hours a result is kept after the transcription is completed |

### Worker

| Variable | Default | Read by | Values | What it does |
|---|---|---|---|---|
| `WORKER_CONCURRENCY` | `0` | `worker` | 0 to 256 | Windows one worker runs at once at most. `0`: as many as the engine has slots. A bigger value is lowered to the slots |
| `WORKER_PLAN_CONCURRENCY` | `2` | `worker` | 1 to 64 | Plans one worker runs at once, never more than the downloads of the engine. Each plan reads the audio of one medium |
| `WORKER_PIPELINE_REQUESTS` | `0` | `api`, `worker` | 0 to 1000 | Requests in the pipeline at most (in `awaiting_media`, `preparing`, `prepared` or `transcribing`, plus plans claimed and not started yet) before another queued request is let in, whether asked through the API or by an order. `0`: the slots of the engine plus the prepared reserve |
| `WORKER_PREPARED_RESERVE` | `0` | `api`, `worker` | 0 to 1000 | Requests kept asked for their medium, being prepared or prepared and waiting for a slot, so that a slot never waits for a download. `0`: as many as the engine has slots, following them as they change |
| `WORKER_WINDOWS_PER_REQUEST` | `0` | `api`, `worker` | 0 to 256 | Windows of one request at once at most. `0`: a fair share of the slots between the requests with windows running or due, the extra slots to the first by priority |
| `WORKER_MAX_ATTEMPTS` | `10` | `worker` | 1 to 50 | Attempts of a job before it fails its request |
| `WORKER_POLL_MIN_MS` | `500` | `worker` | Whole number, at least 50 | Shortest wait between two looks at the queue |
| `MEDIA_REQUEST_TIMEOUT_MS` | `600000` | `worker` | Whole number, at least 10000 | How long a request ordered without the address of its medium waits for `provide_media` before `media_requested` is published again |
| `MEDIA_REQUEST_ATTEMPTS` | `3` | `worker` | 1 to 20 | How many times the medium is asked for before the request is rejected with `media_unreachable` |
| `WORKER_POLL_MAX_MS` | `5000` | `worker` | Whole number, at least 100 | Longest wait between two looks at the queue when it is empty. The reservation of a job lasts ten times this value and at least five minutes |

### Retention

All are read by `worker`. Each is a whole number, at least 1, except `RETENTION_INTERVAL_MS`, at least 1000.

| Variable | Default | What it does |
|---|---|---|
| `RETENTION_INTERVAL_MS` | `3600000` | How often the cleaning jobs are queued, one hour by default |
| `RETENTION_REQUEST_DAYS` | `30` | Days a finished request is kept; it then leaves a tombstone |
| `RETENTION_TOMBSTONE_DAYS` | `365` | Days the tombstone of a deleted request is kept; meanwhile its `request.uuid` cannot be used again |
| `RETENTION_FINISHED_JOB_DAYS` | `7` | Days a finished job is kept in the queue table |
| `RETENTION_FAILED_JOB_DAYS` | `30` | Days a failed job is kept, to investigate it |
| `RETENTION_ENGINE_CALL_DAYS` | `30` | Days the log of calls to the engine is kept |
| `RETENTION_AUDIT_DAYS` | `365` | Days the audit log is kept |
| `RETENTION_MESSAGE_DAYS` | `7` | Days a message already sent or processed is kept |
| `RETENTION_METRIC_DAYS` | `30` | Days the messaging metrics are kept |

### Events and orders

| Variable | Default | Read by | Values | What it does |
|---|---|---|---|---|
| `EVENTS_ENABLED` | `true` | All | `true`, `false` | Write events to the outbox. Set it to `false` when nobody consumes events and no publisher runs, so that the outbox does not grow |
| `EVENT_NAMESPACE` | `transcription` | All | Lower-case letters, digits, dots, dashes and underscores | Prefix of the routing keys of orders and events |
| `EVENT_MAX_BYTES` | `1048576` | All | Whole number, at least 4096 | Largest event. A larger result is published in ordered parts. Lower it if your broker limits messages below 1 MiB |
| `RABBITMQ_URL` | Required | `publisher`, `subscriber` | An address starting with `amqp://` or `amqps://` | The broker. With `amqps://` the connection is encrypted with TLS and the certificate of the broker is checked; use it in every deployment outside a test machine |
| `NODE_EXTRA_CA_CERTS` | None | `publisher`, `subscriber` | Path of a PEM file | A variable of Node.js itself, read when the process starts: extra certificate authorities to trust. Set it when the certificate of the broker is issued by a private certificate authority, so that an `amqps://` connection can check it |
| `EVENT_EXCHANGE` | `events` | `publisher`, `subscriber` | Same characters as `EVENT_NAMESPACE` | The topic exchange of orders and events |
| `PUBLISH_INTERVAL_MS` | `2000` | `publisher` | Whole number, at least 100 | How often the publisher reads the outbox. Lower it for events that arrive sooner |
| `PUBLISH_BATCH_SIZE` | `100` | `publisher` | 1 to 10000 | Events sent per reading of the outbox |
| `OUTBOX_ORDER_RETRY_MS` | `60000` | `publisher` | 1000 or more | Wait before an order is sent again when its receiver has no queue yet. A fact of the service that nobody listens to is not sent again: it counts as published |
| `RESILIENTMQ_METRICS_ENABLED` | `true` | `publisher`, `subscriber` | `true`, `false` | Keep the figures of the messaging library that `GET /v1/operations/metrics` shows |
| `ORDER_QUEUE` | `transcription.orders` | `subscriber` | Same characters as `EVENT_NAMESPACE` | Queue the orders are read from |
| `ORDER_RETRY_QUEUE` | `<ORDER_QUEUE>.retry` | `subscriber` | Same characters as `EVENT_NAMESPACE` | Queue where an order waits `ORDER_RETRY_DELAY_MS` before it is tried again |
| `ORDER_DEAD_LETTER_QUEUE` | `<ORDER_QUEUE>.dead` | `subscriber` | Same characters as `EVENT_NAMESPACE` | Queue of the orders that ran out of attempts. It can be one queue shared with other services |
| `ORDER_PREFETCH` | `16` | `subscriber` | 1 to 1000 | Orders taken from the broker at once |
| `ORDER_MAX_ATTEMPTS` | `5` | `subscriber` | 1 to 100 | Attempts of an order before it goes to the queue `ORDER_DEAD_LETTER_QUEUE` |
| `ORDER_RETRY_DELAY_MS` | `10000` | `subscriber` | Whole number, at least 100 | Wait before an order is tried again |

### Message security

Every part is optional and off by default, and each one is turned on by itself. `api`, `worker` and `subscriber` sign what they write to the outbox, and `subscriber` also checks the orders it takes and opens their sealed fields. `publisher` only sends messages that are already signed, so it reads none of these variables. Every file named is read once, when the process starts: a file that is missing or holds a key of the wrong kind stops the process at once. See [Security](page:concepts/security) for what each part protects against.

| Variable | Default | Read by | Values | What it does |
|---|---|---|---|---|
| `EVENT_SIGNING_KEY_FILE` | None | `api`, `worker`, `subscriber` | Path of a file with an Ed25519 private key in PEM | Signs every message the service writes to its outbox. The fingerprint of the key travels in the header `x-signature-key` and the signature in `x-signature`. Empty, the messages go unsigned. Give the same file to the three processes |
| `EVENT_SIGNATURE_CHECK` | `off` | `api`, `worker`, `subscriber` | `off`, `verify`, `require` | How the signature of every order taken is checked. `off` does not look at it. `verify` rejects an order signed by an unknown key, by a key that may not sign its type, or with a signature that does not hold, and takes unsigned orders. `require` also rejects unsigned orders. Any value but `off` needs `EVENT_TRUSTED_KEYS_FILE` |
| `EVENT_TRUSTED_KEYS_FILE` | None | `api`, `worker`, `subscriber` | Path of a JSON file `{"keys":[{"name","public_key","types"}]}` | The Ed25519 public keys whose signatures the service trusts, each with a name for the log and, in `types`, the message types it may sign: an exact type such as `transcription.transcribe_media`, or a prefix ending in `*` such as `transcription.*`. An empty or missing `types` lets the key sign any type |
| `EVENT_RECIPIENT_KEYS_FILE` | None | `api`, `worker`, `subscriber` | Path of a JSON file `{"keys":[{"namespace","public_key"}]}` | The X25519 public key of each receiver, by its namespace. A sensitive field sent to a receiver listed here is sealed for it; otherwise it travels in clear, protected only by TLS. Only the first entry of a namespace is used. The events of this service carry no sensitive field, so in this version the file changes none of them |
| `EVENT_ENCRYPTION_KEY_FILE` | None | `api`, `worker`, `subscriber` | Path of a file with one or more X25519 private keys in PEM | The keys that open the fields sealed for this service, such as `media.url` of `transcribe_media`. List the new key next to the old one while a key is rotated. A sealed field that none of these keys opens rejects the order, whatever `EVENT_ENCRYPTION_CHECK` says |
| `EVENT_ENCRYPTION_CHECK` | `off` | `api`, `worker`, `subscriber` | `off`, `require` | `require` rejects an order whose fields the service expects sealed came in clear; in this service that is `media.url` of `transcribe_media`. `off` takes them in clear and still opens those that come sealed. `require` needs `EVENT_ENCRYPTION_KEY_FILE` |

`node dist/main.keys.js --event-keys --namespace transcription` creates both private keys and prints the entries other services add to their files. [Events and orders](page:guides/events-and-orders) shows the whole procedure.

## Engine

All the variables of this part are read by the engine only.

### Connection and access

| Variable | Default | Values | What it does |
|---|---|---|---|
| `ENGINE_PORT` | `8090` | Whole number, at least 1 | Port the engine listens on |
| `ENGINE_TOKEN_FILE` | None | Path of a file | File with the token shared with the control plane, at least 32 characters. It wins over `ENGINE_TOKEN`. One of the two is required |
| `ENGINE_TOKEN` | None | Text, at least 32 characters | The token itself |

### Models

| Variable | Default | Values | What it does |
|---|---|---|---|
| `ENGINE_MODEL` | `cohere-transcribe-2.0-nano` | A name of the catalogue, or `fake` | The main model. `fake` runs a model without weights, for tests. See [Choose a model](page:guides/choose-a-model) |
| `ENGINE_LANGUAGE_MODEL` | The main model when it is Cohere Transcribe; `whisper-tiny` otherwise | A name of the catalogue | The model that tells the language of each region. It must be a Whisper or Cohere model |
| `ENGINE_LANGUAGE_ROUTES` | Empty | `language=model` pairs separated by commas | Languages sent to a model other than the main one, for example `ru=whisper-large-v3-turbo,uk=whisper-large-v3-turbo` |
| `MODELS_FILE` | Empty | Path of a JSON file | A catalogue of your own that replaces the built-in one. See [Add your own model](page:guides/add-your-own-model) |
| `MODEL_DIR` | `/models` in the image and in the Kubernetes base; `./models` when the engine runs outside them | Path of a folder | Where the weights are kept, one folder per model. Put it on a persistent volume |

### Capacity

| Variable | Default | Values | What it does |
|---|---|---|---|
| `ENGINE_MEMORY_SHARE` | `0.9` | Decimal number, at least 0.1 | Part of the memory of the container the engine plans for. The memory figures of the catalogue are already measured peaks; the other 10 % is the margin. Lower it if the container runs out of memory; with `0.8` and the default model, a container of 6 GiB has one slot only |
| `ENGINE_SLOTS` | `0` | Whole number; `0` means planned | Windows the engine transcribes at once. Set it only after measuring |
| `ENGINE_PREPARE_SLOTS` | `1` | Whole number, at least 1 | Media analysed at once for their speech and languages, apart from the slots; each takes the analysis memory of the model that identifies languages (`analysis_memory_mb`, 768 MB for the default model), whatever the length of the medium |
| `ENGINE_DOWNLOADS` | `0` | Whole number; `0` means as many as slots | Media read into audio at once, apart from the slots; each takes about 64 MB and one core (ffmpeg runs with `-threads 1`), counted before the slots are |
| `ENGINE_ANALYSIS_THREADS` | `2` | Whole number, at least 1 | Threads of each analysis lane, with which the model that identifies languages hears the regions of a medium; the voice detector runs on one of them. The lanes together take at most a quarter of the cores. When that model is a Whisper that also transcribes, it runs with the threads of a slot instead |
| `ENGINE_THREADS_PER_SLOT` | `0` | Whole number; `0` means planned | Threads of each slot. Planned as the cores the analysis lanes and the downloads leave, shared between the slots, at most 8. A value set by hand only leaves room for the analysis lanes, and the downloads share the cores of the slots; one that does not fit is cut, and the log says so |
| `ENGINE_BATCH_SIZE` | `0` | Whole number; `0` means planned | Regions given to a model together. Planned as twice the threads the slots are planned with (4, or `ENGINE_THREADS_PER_SLOT`), at most 16 |

The operating point of the study is 3 slots, 6 threads per slot and batches of 4 for the default model in a container of 20 cores and 8 GB; with the downloads and the analysis counted, it needs `ENGINE_DOWNLOADS=1` and `ENGINE_ANALYSIS_THREADS=1` to stay within the 20 cores. See [Deployment and sizing](page:guides/deployment-and-sizing#reproducing-the-studys-operating-point).

### Speech and languages

| Variable | Default | Values | What it does |
|---|---|---|---|
| `REGION_MAX_SECONDS` | `28` | Decimal number, at least 1 | Longest piece of speech given to a model in one go. Lower it only for a model of your own that takes shorter pieces. A request through the API may set its own with `options.region_max_seconds`, within the clip of the model |
| `ENGINE_LOOP_REPEATS` | `10` | Whole number: `0`, or at least 2 | Fewest consecutive repetitions of one word, or of one group of up to four words, that the engine takes for a repetition loop of the model. A piece with a loop is decoded again in two parts, split where the loop starts; if the loop comes back, its words are left out, the words around it are kept and the stretch is listed in `review` of the result. Real speech repeats too ("bla bla bla", eight times, is not a loop); a model in a loop writes the same word hundreds of times. Words are compared without case, accents or punctuation. `0` turns the search off; `1` stops the engine at start |
| `LANGUAGE_CANDIDATES` | Empty | Language codes separated by commas, such as `es,en,fr,pt,it` | The languages the engine chooses among when a request states none. Empty leaves the choice open to every language it can identify and transcribe. The languages a request states win over it. With a single code, nothing is detected and every region takes it. A code the engine cannot identify and transcribe stops it at start |
| `LANGUAGE_SAMPLE_SECONDS` | `10` | Decimal number, at least 1 | Seconds of each region heard to tell its language. In the study, 10 seconds told the language as well as 30 |
| `LANGUAGE_MIN_SPAN_SECONDS` | `4` | Decimal number, at least 0 | A region shorter than this takes the language around it. `0` switches this off |

### Media

| Variable | Default | Values | What it does |
|---|---|---|---|
| `MEDIA_ALLOWED_HOSTS` | Empty | Hosts separated by commas | Hosts that may hand a medium over, checked again when the audio is read. Where one of them redirects to is not asked to be on the list. Use the same value as in the control plane |
| `ALLOW_PRIVATE_NETWORKS` | `false` | `true`, `false` | Accept HTTP and private addresses. Only for tests and closed networks |
| `MAX_MEDIA_SECONDS` | `43200` | Whole number, at least 1 | Longest medium accepted, 12 hours by default. A longer one is rejected with `media_too_long` |
| `MEDIA_TIMEOUT_SECONDS` | `3600` | Whole number, at least 1 | Longest time to read the audio of one medium, one hour by default |
| `MEDIA_TIMEOUT_PER_SECOND` | `0.25` | Decimal, at least 0 | Seconds a download may take per second of media, once ffprobe knows its length; the download is stopped at `MEDIA_TIMEOUT_PER_SECOND` × length + `MEDIA_TIMEOUT_MARGIN_SECONDS`, never later than `MEDIA_TIMEOUT_SECONDS` |
| `MEDIA_TIMEOUT_MARGIN_SECONDS` | `120` | Whole number, at least 1 | Seconds added to the proportional download time; when the length of the media is unknown, only `MEDIA_TIMEOUT_SECONDS` applies. |
| `MEDIA_MAX_BYTES` | `21474836480` | Whole number, at least 1 | Declared limit of the size of one medium, 20 GiB by default. The engine reads and checks the variable; in version 1.0.0 the limits applied while reading a medium are its duration and the timeout |

### Cache

| Variable | Default | Values | What it does |
|---|---|---|---|
| `ENGINE_CACHE_DIR` | `/tmp/speech-engine` | Path of a folder | Where the audio of the media being worked on is kept. It must be writable and large enough: about 115 MB per hour of medium |
| `ENGINE_CACHE_TTL_SECONDS` | `21600` | Whole number, at least 60 | Audio not used for this long is deleted, even if it was never released. Six hours by default |

### For tests and tuning

| Variable | Default | Values | What it does |
|---|---|---|---|
| `ENGINE_DETECTOR` | Not set | `energy` | Replaces the voice detector by a simple one based on loudness. For the tests of the engine only |
| `ONEDNN_PRIMITIVE_CACHE_CAPACITY` | `16`, set by the engine when a PyTorch model is loaded and the variable is not set | Whole number | A setting of the numerical library under PyTorch. Leave it alone unless you tune memory use |
| `OMP_WAIT_POLICY` | `PASSIVE`, set by the engine when the variable is not set | `PASSIVE`, `ACTIVE` | The threads of OpenMP (PyTorch and CTranslate2) sleep while they wait instead of spinning |
| `GOMP_SPINCOUNT` | Not set | Whole number | When set, wins over `OMP_WAIT_POLICY`: how long an OpenMP thread spins before it sleeps |
| `OMP_NUM_THREADS`, `OPENBLAS_NUM_THREADS`, `RAYON_NUM_THREADS` | `1`, set by the engine when the variable is not set | Whole number | Threads of the libraries the plan gives no threads to; the models get theirs from the plan |
| `TOKENIZERS_PARALLELISM` | `false`, set by the engine when the variable is not set | `true`, `false` | Whether the tokenizers run threads of their own |

## Docker Compose file

These are read by Docker Compose itself, from the shell or from a `.env` file next to `docker-compose.yaml`. They are not variables of the processes.

| Variable | Default | What it does |
|---|---|---|
| `POSTGRES_PASSWORD` | Required | Password of the PostgreSQL container. It must match the password in `DATABASE_URL` |
| `RABBITMQ_PASSWORD` | `change-me` | Password of the RabbitMQ container. It must match the password in `RABBITMQ_URL` |
| `TRANSCRIPTION_PORT` | `3000` | Port of the host where the API listens |
| `TRANSCRIPTION_ENGINE_MEMORY` | `16g` | Memory limit of the engine container, from which the engine plans its slots |
| `TRANSCRIPTION_ENGINE_CACHE_SIZE` | `20g` | Size of the temporary space of the engine |
| `TRANSCRIPTION_IMAGE` | `ghcr.io/didactika/transcription-service:1.0.0` | Image of the four processes |
| `TRANSCRIPTION_MIGRATE_IMAGE` | `ghcr.io/didactika/transcription-service:1.0.0-migrate` | Image that applies the database migrations |
| `TRANSCRIPTION_ENGINE_IMAGE` | `ghcr.io/didactika/transcription-service-engine:1.0.0` | Image of the engine |
| `TRANSCRIPTION_ENV_FILE` | `./transcription-service.env` | File with the variables of the control plane |
| `TRANSCRIPTION_ENGINE_ENV_FILE` | `./engine.env` | File with the variables of the engine |

## The smallest configuration

For the API and a worker, without events:

```bash
DATABASE_URL=postgresql://transcription:change-me@postgres:5432/transcription
PUBLIC_BASE_URL=https://transcription.example.org
AUTH_KEYS_FILE=/run/secrets/transcription-service/keys.json
ENGINE_URL=http://engine:8090
ENGINE_TOKEN_FILE=/run/secrets/transcription-service/engine-token
MEDIA_ALLOWED_HOSTS=media.example.org
EVENTS_ENABLED=false
```

For the engine:

```bash
ENGINE_TOKEN_FILE=/run/secrets/transcription-service/engine-token
MEDIA_ALLOWED_HOSTS=media.example.org
MODEL_DIR=/models
```
