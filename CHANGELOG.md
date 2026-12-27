# Changelog

Every change that matters to whoever deploys or calls the service. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and versions follow
[Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- Engine: `LANGUAGE_CANDIDATES`, the languages the engine chooses among when a request states none,
  such as `es,en,fr,pt,it`. With an open choice, noise or a mumbled phrase could be named a language
  nobody speaks in the medium, and written in it, even in another alphabet. The languages a request
  states win over it; a single code is taken without identifying; a code the engine cannot identify
  and transcribe stops it at start. Empty, the default, leaves the choice open as before.
- The study of language identification holds a measurement with 27 whole lessons: limited to five
  languages, Cohere Transcribe differs from the judge in 50 regions of 4223 and Whisper tiny in 102.
  The recommended configuration for requests without a language is now Cohere Transcribe telling the
  languages with `ENGINE_ANALYSIS_THREADS=4`. A full queue then runs at 26.6 hours of audio per
  hour, against 35.9 with Whisper tiny telling them.

- The `transcribe_media` order also takes `options.region_max_seconds`, with the same bounds as the
  API; a value the model cannot take ends the request with `transcription_failed` and
  `option_unsupported`. An order without it is transcribed as before.
- `options.transcript_mode` in `POST /v1/transcriptions` and in the order `transcribe_media`:
  `verbatim` (default) keeps fillers, false starts and repetitions; `clean` leaves them out.
  Only Cohere Transcribe 2.0 writes `clean` (its processor takes `transcript_mode`); the engine
  passes it to the model for every piece, also when it decodes a looping piece again.
- `options.region_max_seconds` in `POST /v1/transcriptions` only: the longest region of speech
  the engine cuts for that request, instead of its `REGION_MAX_SECONDS`. The schema takes a
  number above 0 and up to 600; the model bounds it to its clip: 1 to 35 s for Cohere
  Transcribe 2.0 (`max_audio_clip_s` of its feature extractor), 1 to 30 s for the others.
  An order does not take it; like any unknown field of an order, it is dropped.
- `422 option_unsupported`: options the model of the engine cannot do are refused before
  anything is stored, with `allowed` (`{transcript_mode: [...], region_max_seconds: {min, max}}`)
  and a plain `detail`. `allowed` appears in no other answer or event. When the engine does not
  answer the check, the request is taken and the engine refuses the options before it reads
  the medium; an order the model cannot do ends with `transcription_failed` and the failure
  code `option_unsupported` (`side: requester`, no `allowed`). No option is ever ignored.
- Engine: every model of the catalogue declares `transcript_modes` and `clip_seconds`; an entry
  that declares a style its adapter cannot ask for stops the engine at start-up. New route
  `POST /engine/v1/options` checks the options of a request against the models of its
  languages; `POST /engine/v1/media` takes `transcript_mode` and `region_max_seconds`, and
  `POST /engine/v1/media/{id}/windows` takes `transcript_mode`. Without them, every call
  behaves as before.

- Engine: repetition loops of the speech model are found and handled. A run where the same
  word, or the same group of up to four words, repeats at least `ENGINE_LOOP_REPEATS` times
  (10 by default; `0` turns it off) is a loop; words are compared without case, accents or
  punctuation, so real repetitions such as "bla bla bla" said eight times pass. A piece with a
  loop is decoded again in two parts, split where the loop starts, because decoding is
  deterministic and the same piece loops the same way again. When the loop comes back, its
  words are left out, the words before and after it are kept, and the stretch is reported.
  New counters at `/metrics`: `speech_engine_loops_found_total`,
  `speech_engine_loops_recovered_total` and `speech_engine_loops_cut_total`.
- `transcript.review`: the stretches left out of a result for someone to check, each
  `{start_ms, end_ms, reason}` with `reason` `repetition`, empty when none was. It is in the
  answer of the engine for a window, in the JSON of `GET /v1/transcriptions/{uuid}/result` and
  in every part of `transcription_completed`. The transcription is still `completed`.
- Migration `20261216233000_transcript_review`: the jsonb column `review`, default `'[]'`, in
  `transcription.media_window` and `transcription.transcript`. Columns are only added.

### Changed

- Engine: `ENGINE_THREADS_PER_SLOT` set by hand only leaves room for the analysis lanes. It was also cut to
  make room for the downloads, which mostly wait for the network: 2 slots of 8 threads beside 4
  analysis threads became 2 of 7 in 20 cores. The plan worked out by the engine does not change.
- Engine: the threads of OpenMP (PyTorch and CTranslate2) sleep while they wait
  (`OMP_WAIT_POLICY=PASSIVE` unless the environment sets it), and the sessions of ONNX Runtime with
  several threads do not spin (`session.intra_op.allow_spinning=0`). Spinning kept every thread of a
  slot runnable between the operations of the decoder: three slots of 6 threads kept 17.2 threads
  in the load of the node and 16.7 cores busy, and now keep 10.5 and 9.8, at 3.5 % less speed.
- Engine: the memory plan uses figures measured in the engine. Cohere Transcribe 2.0 nano takes
  1280 MB per transcription at its peak with batches of 8 (was 768 MB, measured up to 1194 MB with
  three at once), an analysis lane takes `analysis_memory_mb` of the model that identifies languages
  (new catalogue field, 768 MB for Cohere Transcribe; it was the memory of a transcription), a
  download 64 MB (was 128 MB; ffmpeg measured 12 MB for audio and 16 MB for a 720p video), and
  `ENGINE_MEMORY_SHARE` is 0.9 by default (was 0.8), since the figures are peaks. The production
  container of 20 cores and 6 GiB keeps 2 slots of 8 threads; a third slot, which reached 6074 MiB
  of 6144 MiB in the measurements, is never planned there. A container of 20 cores and 8 GiB now
  plans 3 slots of 5 threads. Deployments that set `ENGINE_MEMORY_SHARE=0.8` must set 0.9 or remove
  it, or a 6 GiB engine plans 1 slot. The log line of the plan tells the memory it counts on and
  warns when slots set by hand need more than the budget.
- Engine: Whisper tiny declares `analysis_memory_mb` 256 (measured 234 MiB for an hour), so naming
  it as the language model beside Cohere Transcribe (`ENGINE_LANGUAGE_MODEL=whisper-tiny`) keeps the
  two slots of a 6 GiB engine. It tells the languages of an hour in 12.7 to 24.5 s where Cohere
  Transcribe takes 214.8 s; a queue of media without their language ran at 37.5 hours of audio per
  hour instead of 13.7. The measurements are in the new study page "Efficiency of the engine".
- Queue and database at bulk volumes, measured with 2 000, 20 000 and 100 000 rows in
  `process_queue` and a bulk of 2 000 orders against a fake engine (see
  [Queue and database performance](docs/en/guides/queue-performance.md)):
  - Every connection opens with `jit=off`: the planner priced the claims past `jit_above_cost` and
    PostgreSQL compiled them at every call (a window claim of 13 ms spent 450 ms compiling at
    100 000 rows). Not set behind PgBouncer (`pgbouncer=true`) or when the address sets `options`.
  - The claim of a window works out the share of every request in one pass over the windows
    running or due: 9 / 63 / 541 ms become 2.9 / 2.3 / 2.4 ms at 2 000 / 20 000 / 100 000 rows.
    The expression index `process_queue_window_request_idx`, which nothing reads any more, is
    dropped (`CONCURRENTLY`).
  - The claim of a plan finds the first queued plan once per claim and reads the status of a
    request by its key, never through a join that statistics taken before a bulk turn into a scan
    of every queued request per plan: 3.9 / 27 / 224 ms become 2.0 / 6.7 / 29 ms with room in the
    pipeline, 1.4 / 9.1 / 88 ms become 1.3 / 6.4 / 29 ms without.
  - A pass of the worker stops asking for a kind of work that came back short within `refillMs`;
    each route names the kinds it feeds (`feeds`), which are asked for again as soon as one of its
    jobs ends. Half of the claims of a bulk were such empty questions.
  - The result of a job is written with one statement, without a transaction of its own.
  - `/v1/operations/metrics` reads the figures of the messaging library in the namespace of the
    service (an index range instead of every figure kept) and the calls of the engine through a
    new index on `engine_call.updated_at` (`CONCURRENTLY`).
  - `process_queue`, `request`, `media_window`, `outbox_events` and `inbox_events` are analyzed
    after 2 % and vacuumed after 5 % of their rows change, so the statistics follow a bulk.
  - A worker claims every kind of work in one statement (`claimEach`: one `LATERAL` per kind, each
    up to its own room, `FOR UPDATE SKIP LOCKED`), and writes the results of the jobs that ended
    together in one statement (`saveMany`); a failed job is still written on its own, in the
    transaction that fails what it belongs to. As in the captioning service.
  - The outbox is claimed in one statement and the publications confirmed together are written
    together (`BatchedOutbox`), and the metric events of the bus are written in batches of up to
    500 a second (`BatchedMetricsSink`), instead of one statement and one commit each. As in the
    captioning service.
- Documentation, examples and comments describe requesters and media providers generically: the
  service assumes nothing about who orders a transcription or who hands the medium over. The
  `provide_media` example carries a plain signed HTTPS address, key examples use the invented
  requester `example-requester`, and the load-test pages call the model that ran beside the
  transcription "another workload". The README lists `provide_media` and `media_requested` among
  the messages. No message, field, routing key, setting or failure code changed.

### Fixed

- `keys --event-keys` refuses a `--types` that names no type (`""` or `" , "`). `" , "` printed a
  trusted key with `types: []`, which may sign every message: look for that in
  `EVENT_TRUSTED_KEYS_FILE` and replace it with the types of its service.
- `keys --expires` takes only an ISO 8601 date, or a date and time with `Z` or an offset. An empty
  value issued a key that never expired, a time without an offset was read as the local time of
  the machine, and a day that does not exist, such as `2030-02-31`, was moved into the next month.
- Engine: analysing a medium read its whole audio into memory, several times over, to find its
  speech: 849 MB more for an hour of audio, 2242 MB for three hours, and a medium of twelve hours
  (the longest the engine accepts) ran a 6 GiB engine out of memory. The voice detector now reads
  the cache in chunks of five minutes, with the same result to the bit: 187 MB for an hour, 258 MB
  for twelve hours.
- Publisher: the messaging library closed and opened its AMQP connection again for every message
  the broker returned for having no queue bound, which is every event nobody listens to: hundreds of
  reconnections and heartbeat errors in a bulk of 2 000, and publications in flight failed with the
  connection. `SteadyEventPublisher` reconnects only when the connection is really down, as in the
  captioning service.
- `DB_CONNECTION_LIMIT` and `DB_POOL_TIMEOUT` now apply also with `DATABASE_URL` set, before the
  `connection_limit` and `pool_timeout` of the address.
- Database pool: `connection_limit` and `pool_timeout` of the address (`DB_CONNECTION_LIMIT`,
  `DB_POOL_TIMEOUT`) were ignored by `pg`, which opened ten connections whatever they said and let
  a query wait for one for ever. The pool now takes both from the address.
- `tools/bench.mjs` read pages as `{ items, next_cursor }`, which the API no longer answers, and
  waited an hour for requests it could not see; it reads the HAL pages by cursor.
- Orders: an order with a NUL character or broken UTF-16 anywhere could not be recorded in the
  inbox (`jsonb`), and the library put it back in the queue for ever, holding a prefetch slot. The
  inbox now records a copy with those characters written as U+FFFD (`StorableInbox`), and the
  handler sets the order aside as off its schema, once.
- API, rate limit: the limit counted every caller by its address, because it ran before the
  credential was checked, so callers behind one address shared one budget and a valid key got
  `429` for the failures of others. Requests are now counted per identity, and failed
  authentications per address; an address past the limit is answered `429` before any credential
  is checked. The health routes are no longer limited. `@nestjs/throttler` is no longer used.
- API: `transcriptions:read_all` let a requester cancel the transcriptions of others and take
  their `request.uuid` (`200` with a request that was not its own). It reads them only now:
  `DELETE` answers `404` and `POST` with their `request.uuid` answers `409 request_uuid_taken`.
- API: the same `request.uuid` asked for several times at once answered `201` to every call,
  also to another requester, which got the request of someone else. Exactly one call answers
  `201` now; the others of the same requester `200`, those of another requester `409`.
- API and orders: a NUL character or broken UTF-16 in `request.reference`, `media.content_type`
  or `media.url`, or in the `reference` filter, answered `500`; in an order it made the whole
  batch of orders recorded with it fail and end in the dead-letter queue. Such text answers
  `400` and such an order is acknowledged and logged as not following its schema. The
  subscriber also writes an order alone when the batch it came with is refused, so one order
  never takes the others with it.
- API: a cursor altered by hand (a date or uuid that is not one, a negative or non-numeric total)
  answered `500` or a page with a negative `total`; it answers `400` now. `page` and `limit`
  take decimal digits only (`0x10` and `1e1` were read as numbers).
- Orders: a field the service does not know inside `request`, `media` or `options` made the
  order be ignored while one at the root was accepted, so a sender adding a field lost its orders
  silently. Unknown fields are left out at every level, as AsyncAPI allows.
- Orders: when several `provide_media` for one request were applied together, the last to arrive
  won even when it was the older one, and an older refused address rejected the request despite a
  newer valid one. The newest by `fired_at` counts now.
- Service keys: a key remembered after a successful check kept working for up to a minute past its
  `expires_at`; it stops at its expiry now.
- API: `413` and `415` are in the contract of `POST /v1/transcriptions`, with the titles
  `Payload too large` and `Unsupported media type`; AsyncAPI states the limits the service
  applies to orders (`maxItems`, `maximum`, `maxLength`, `exclusiveMinimum`) and that language
  codes are taken in any case.
- Tests build the HTTP server as `main.api.ts` does (query strings read with `qs`, body limit,
  security headers), so they check what runs.
- Worker: a kind of work may have a maximum runtime (`maxRuntimeMsFor`); a run past it has its
  signal aborted, so work that can stop does, and counts as a failed attempt, so a stuck call never
  holds a slot for ever. Runners receive the signal. Queueing takes a delay measured by the database
  clock (`delayMs`). A kind with no runner fails instead of being reported as canceled.
- `created_at` and `updated_at` are stamped by the database clock: triggers set `created_at` on
  every insert and `updated_at` on every insert and update, for every table of the service (the
  tables of the bus library excepted), with `clock_timestamp()` so rows of one transaction keep
  their order. Prisma stamped them with the clock of the host that wrote, which drifts between
  replicas.

### Changed

- Code layout: every `interface` and `type` lives in a declaration file
  (`src/types/<feature>/<name>.types.d.ts`, tests: `tests/support/types/<name>.types.d.ts`); zod schemas
  and constants that types derive from stay in their module (`src/shared/http/page-query.schema.ts`,
  `src/modules/auth/scopes.ts`). `npm run typecheck` also checks the declaration files without
  `skipLibCheck`. Nothing changes for callers.
- **Statuses (API and events).** Each status of a request means one thing. `planning` is renamed
  `preparing` (a migration renames the value; no data is lost). New `prepared`: the medium is cut
  into windows and no window has started yet; `transcribing` starts with the first window and
  `assembling` with the last one done. New `rejected` for what only the requester can fix (an
  address that may not be read or no longer opens the medium, a medium that is not acceptable,
  languages without a model); `failed` is kept for the service's side. After `provide_media`
  a request goes from `awaiting_media` straight to `preparing`. The status filter of
  `GET /v1/transcriptions` takes the new values.
- **New fields.** A request shows `stage` (`waiting_lane`, `reading`, `reading_again`,
  `retrying`), `waiting_for` (`pipeline`, `requester`, `engine_lane`, `engine_busy`,
  `engine_outage`, `operator`, `window_slot`), `windows.running`, `media.requests` and
  `media.attempt`; the history keeps a closed set of reasons. `failure` (API and
  `transcription_failed`) gains `side` (`requester` or `service`) and the codes `engine_rejected`
  and `event_too_large`. Windows gain the status `RUNNING`, engine calls are written `started`
  before they are sent, and skipped jobs carry `details.skippedReason` (`request_canceled`,
  `request_failed`, `request_ended`, `window_gone`).
- **Cancellation.** Canceling a request that already ended (completed, rejected, failed,
  canceled) leaves it as it is, with its result, and publishes nothing; a request still being
  worked on has its queued jobs skipped, its engine calls closed and its medium released.
- **Scheduling.** The slots of the engine are shared fairly between the requests with windows:
  with S slots and N requests each runs S / N windows at once and the first S mod N by priority
  one more (`WORKER_WINDOWS_PER_REQUEST` sets a fixed cap instead). As many media as slots are kept
  asked for, prepared or ready ahead of the slots (`WORKER_PREPARED_RESERVE`), and the pipeline
  holds by default the slots plus that reserve (`WORKER_PIPELINE_REQUESTS`; it was three per
  slot). The cap applies to requests asked through the API too, one let in per claim.
  `GET /v1/operations/engine` shows the limits and the requests at each step in `scheduling`.
  A migration adds an index on the request of each window. Engine: `ENGINE_DOWNLOADS` defaults to
  as many as slots, each counted in the memory before the slots.
- An engine outage never spends attempts: jobs wait as long as it lasts, and once a job has
  waited longer than `ENGINE_UNAVAILABLE_GRACE_MS` an alert `engine_unavailable` is raised. An
  engine that refuses the token (401, 403) makes the jobs wait for an operator, with the alert
  `engine_unauthorized`, instead of failing requests; 400 and non-retryable 422 answers end the
  request at once. New `ENGINE_CALL_DEADLINE_MS` (2 hours) bounds one call in all.
- Engine: work stops as soon as its HTTP caller disconnects (ffprobe/ffmpeg are killed, partial
  audio deleted, the download and analysis lanes freed, counted in
  `speech_engine_abandoned_total`, not as a failure), and every download is bounded by
  `MEDIA_TIMEOUT_PER_SECOND` × media length + `MEDIA_TIMEOUT_MARGIN_SECONDS` (capped by
  `MEDIA_TIMEOUT_SECONDS`).
- `GET /v1/operations/queue` counts only the jobs pending, processing, retrying or failed, and
  reuses the counts for five seconds. A list read by cursor is counted once, on its first page.

### Fixed

- Engine: analysing a medium read its whole audio into memory, several times over, to find its
  speech: 849 MB more for an hour of audio, 2242 MB for three hours, and a medium of twelve hours
  (the longest the engine accepts) ran a 6 GiB engine out of memory. The voice detector now reads
  the cache in chunks of five minutes, with the same result to the bit: 187 MB for an hour, 258 MB
  for twelve hours.

- **Engine threads.** Every thread the engine runs is counted against the cores of its container:
  slots × threads per slot + analysis lanes × `ENGINE_ANALYSIS_THREADS` (new, 2; the lanes
  together at most a quarter of the cores) + downloads ≤ cores. ffprobe and ffmpeg run with
  `-threads 1` (and ffmpeg with `-filter_threads 1`), each download counts one core, and the slots
  get the cores left, at most 8 threads each; the batch size no longer grows with those threads.
  PyTorch models set their threads call by call (a slot transcribes with the threads of a slot,
  the analysis lane identifies with its own), CTranslate2 Whisper keeps one team per slot, or per
  analysis lane for the model that only identifies languages, and NumPy, OpenMP and the
  tokenizers run on one thread unless the environment says otherwise. `ENGINE_THREADS_PER_SLOT`
  set by hand is cut when it does not fit, and the log says so. The first line of the log and
  `GET /engine/v1/capacity` (and so `GET /v1/operations/engine`) give `analysis_threads` and
  `thread_budget`. In a container of 20 cores and 6 GiB the default model now runs 2 slots × 8
  threads, 1 analysis lane × 2 threads and 2 downloads: 20 threads for 20 cores.
- **Media addresses that fail while being read.** A `410` (a signed address that expired or
  was revoked), `401` or `403` met by ffprobe or ffmpeg after the address was checked is
  reported as `media_access_denied`, so the service asks for a new address, instead of
  `media_unsupported`; `502`, `503` (its `Retry-After` told in the message), `504`, `429` and
  network failures are a passing `media_unreachable` that is retried.

- One order that failed rolled back its whole intake batch of up to 200, which was retried and
  could end lost. Each kind of order is applied in a savepoint, and one by one when that fails;
  only the failing order counts the attempt, and out of attempts it fails its request with
  `transcription_failed`.
- A medium prepared for a request canceled meanwhile (a medium in an unsupported language, a
  medium read again after the engine lost it) was kept and never released.
- A result too large for the events was retried until its attempts ran out; it now fails once,
  with `event_too_large`.
- A redelivered `transcribe_media` order with the `request.uuid` of a request past its retention
  transcribed it again. Finished requests leave a tombstone (`RETENTION_TOMBSTONE_DAYS`, 365);
  the API answers 409 `request_uuid_expired` for such a `request.uuid`.
- The subscriber stops its consumer before it writes the orders in hand, and opens one consumer
  however often it is started.

### Removed

- The client no longer takes a 409 `model_not_resident` for an engine that is full: the engine
  never sends it.

### Fixed

- Engine: analysing a medium read its whole audio into memory, several times over, to find its
  speech: 849 MB more for an hour of audio, 2242 MB for three hours, and a medium of twelve hours
  (the longest the engine accepts) ran a 6 GiB engine out of memory. The voice detector now reads
  the cache in chunks of five minutes, with the same result to the bit: 187 MB for an hour, 258 MB
  for twelve hours.

- Worker: the result of a job is written only while its worker still holds the lease, in the
  same statement that checks it; a worker whose lease expired, or that handed its work back on
  shutdown, has its result and everything written with it discarded (`LeaseLostError`). Recovering
  an expired lease counts the lost run as an attempt, so a job that keeps stopping its worker fails
  at `WORKER_MAX_ATTEMPTS` instead of running for ever. A job that keeps waiting fails after six
  hours of waits (or `maxWaits` waits without a time given) with what it was waiting for. Skipped jobs
  release their dedupe key. Leases, retries and waits use the database clock. The pass no longer
  waits for every job in flight when a claim or a write fails, counts the queue at most once a
  minute for its log line, and stops at the end of the shutdown grace. New indexes for the claim
  (type, status, priority, available_at, id) and for retention (status, updated_at).

### Added

- Engine: every medium prepared logs how long each step took (download, wait for an analysis
  lane, speech, languages), so that the slow step of preparing can be told from the logs.

### Fixed

- Engine: analysing a medium read its whole audio into memory, several times over, to find its
  speech: 849 MB more for an hour of audio, 2242 MB for three hours, and a medium of twelve hours
  (the longest the engine accepts) ran a 6 GiB engine out of memory. The voice detector now reads
  the cache in chunks of five minutes, with the same result to the bit: 187 MB for an hour, 258 MB
  for twelve hours.

- The worker looks at the queue every second or so while work runs, not only when a process
  finishes: a long process (a medium being downloaded, a library being synchronised) no longer
  keeps other kinds of work from starting, and the periodic sweeps and the recovery of expired
  leases go on during long passes too. In production a stuck call left the transcription worker
  idle with thousands of plans waiting.

### Changed

- When the engine lost a medium (it restarted), every window of the request that found it lost
  read the whole medium again, so a medium of four windows was downloaded four times. The windows
  of a request now share one read: the first reads it, the others wait for that read.
- The media sweep queues the plan of any queued request left without one, also when it has no
  medium yet: a plan that ended because its request was put back in the queue meanwhile no longer
  leaves the request waiting forever.
- Engine: preparing a medium no longer takes a slot. Media are downloaded into audio in
  `ENGINE_DOWNLOADS` lanes (2, about 128 MB each) and analysed for their speech and languages in
  `ENGINE_PREPARE_SLOTS` lanes (1, the memory of a slot); a medium already downloaded waits for its
  analysis instead of being refused. The slots only transcribe, and the memory of the lanes is
  taken from the budget before the slots are counted: with 8 GiB, 4 slots, 1 analysis lane and 2
  downloads. `/engine/v1/capacity` and `/metrics` tell the lanes.
- Worker: plans run as many at once as the engine downloads (at most `WORKER_PLAN_CONCURRENCY`),
  through their own gate, so a plan never waits behind windows. An order without its medium starts
  down the pipeline only while fewer requests are in it than `WORKER_PIPELINE_REQUESTS` (three per
  slot by default), counting those holding their medium before their plan: before, only those
  waiting for it counted, and media given while the engine was busy piled up until their grants
  expired.

### Fixed

- Engine: analysing a medium read its whole audio into memory, several times over, to find its
  speech: 849 MB more for an hour of audio, 2242 MB for three hours, and a medium of twelve hours
  (the longest the engine accepts) ran a 6 GiB engine out of memory. The voice detector now reads
  the cache in chunks of five minutes, with the same result to the bit: 187 MB for an hour, 258 MB
  for twelve hours.

- A request whose medium arrived while the job that asked for it was still running stayed queued
  with its address and no plan: the queue refused the new plan as a duplicate of the running one.
  The job that asks now waits (it looks again every 10 seconds, and `provide_media` wakes it at
  once), and the media sweep queues the plan of any request left with its address and no plan.
- An expired read grant no longer fails an order: when the engine answers `media_access_denied`
  while planning, or while reading again a medium it lost in a restart, the service asks for a new
  address with `media_requested`, within the same `MEDIA_REQUEST_ATTEMPTS`. A request being
  transcribed keeps its windows and takes the new address with `provide_media`.
- Engine: the cache directory is emptied when the engine starts. Its index lives in memory, so
  what a previous process left there could not be used again, and every restart left its audio on
  the volume until the time to live (6 hours), filling it.

### Changed

- The subscriber only records each order: it stores the message in the inbox, as before, and the
  order in `process_queue` as an `ORDER_INTAKE` job, the orders that arrive together with one
  insert, and then acknowledges. The worker applies them in batches of up to 200 in one
  transaction (cancellations first, then `provide_media`, then new requests created with one
  insert and their plans with one per priority). Orders no longer pile up in RabbitMQ behind slow
  ones. A migration adds the job type.

### Added

- Media on demand: `transcribe_media` may leave `media.url` out. The request is queued without it
  and, when its turn comes, moves to the new status `awaiting_media` and publishes `media_requested`;
  the new order `provide_media` gives the address and puts the request back in the queue ahead of
  the others of its priority. Only as many requests wait for their medium at once as the engine has
  slots, so a requester can give short-lived read grants and only a few are ever open. Without an
  answer the medium is asked again every `MEDIA_REQUEST_TIMEOUT_MS` (10 minutes); after
  `MEDIA_REQUEST_ATTEMPTS` (3) the request fails with `media_unreachable`. A migration adds the
  status and two columns. A requester that signs its orders needs `transcription.provide_media`
  among its `types`.

### Changed

- A request asked for through the API goes before every request that arrived as an order on the bus,
  whatever their priorities (`high`, `normal`, `low` still order each group). Work already running is
  not stopped: the next free slot goes to it.

### Changed

- `operations.engine_call` keeps one row per call the service means to make (`call_key`,
  `attempts`): a retry updates its row instead of adding one. A failed attempt leaves it
  `retrying` (new status), a later success `completed`; it turns `failed` only when nothing will
  call it again: its request failed or was canceled, or its job ran out of attempts. The metrics
  count `retrying` apart. A migration adds the status and the two columns; old rows stay as they are.
- While the engine does not answer (no connection, or 502, 503 or 504, as during a restart) for
  less than `ENGINE_UNAVAILABLE_GRACE_MS` (5 minutes), the jobs wait without spending attempts and
  nothing is written to `engine_call`; the log tells when it stopped and came back. An answer that
  the engine lost a medium (`media_not_found`, after a restart) is not written either: the job
  prepares the medium again, as before.

### Added

- The worker reads the slots of the engine from `/engine/v1/capacity` at start and every
  `ENGINE_CAPACITY_REFRESH_MS` (60 s), and never sends it more `prepare` and `transcribe` calls
  at once than it has slots: the rest wait inside the worker. Windows run as many at once as the
  engine has slots; plans never more than the slots either.

### Changed

- `WORKER_CONCURRENCY` is `0` by default, which follows the slots of the engine; a value set is
  only an upper bound. Nothing has to be matched by hand when the engine gets more cores or memory.
- An answer that the engine is full (`engine_full`) is no longer written to
  `operations.engine_call` as `failed`: the job waits without spending an attempt, as before, and
  the worker logs how many there were once a minute. Reading the capacity is not written either.

- `GET /v1/openapi.json`, `/v1/openapi.yaml`, `/v1/asyncapi.json` and `/v1/asyncapi.yaml` serve the
  contracts of the service, the files kept in `docs/api`, to whoever has the scope `transcriptions:read`.
  The OpenAPI document comes with the address of the deployment as its server. The image now
  carries `docs/api`; `CONTRACTS_DIR` says where the documents are read from.
- `ORDER_RETRY_QUEUE` and `ORDER_DEAD_LETTER_QUEUE` name the two helper queues of the
  subscriber; unset, they stay `<ORDER_QUEUE>.retry` and `<ORDER_QUEUE>.dead`. The dead-letter
  queue can be one queue shared with other services.

### Fixed

- Engine: analysing a medium read its whole audio into memory, several times over, to find its
  speech: 849 MB more for an hour of audio, 2242 MB for three hours, and a medium of twelve hours
  (the longest the engine accepts) ran a 6 GiB engine out of memory. The voice detector now reads
  the cache in chunks of five minutes, with the same result to the bit: 187 MB for an hour, 258 MB
  for twelve hours.

- The engine no longer refuses a medium whose address, on an allowed host, redirects to a
  host off `MEDIA_ALLOWED_HOSTS`: a media provider may redirect to the storage that keeps
  the file, and every such medium failed with `media_host_not_allowed`. The list is asked of
  the address of the request; a redirection must still be HTTPS, without credentials and
  public.
- The engine says where it comes from when it reads a medium: every request carries a
  `Referer` with the origin of the address it was given. A CDN that blocks direct access
  answered `403` to the address a read grant redirected to, and every such medium failed
  with `media_access_denied`.

### Changed

- **Breaking:** `GET /v1/transcriptions` answers HAL as @didactika/prisma-autoread writes it, `{ data,
  pagination, _links }`, instead of `{ items, next_cursor }`. A page is asked by number with
  `page` and `limit`, or by `cursor` with the `pagination.nextCursor` of the previous page;
  `pagination` adds `total` and `totalPages`, and the links are absolute under `PUBLIC_BASE_URL`.
- The log of the calls to the engine is the table `operations.engine_call` (it was
  `operations.webservice_log`), with the column `operation` (`prepare`, `transcribe`…,
  without the `engine.` prefix) and the status type `EngineCallStatus`. A migration
  renames them and keeps every row.
- `RETENTION_OUTBOUND_CALL_DAYS` is now `RETENTION_ENGINE_CALL_DAYS`.
- `GET /v1/operations/metrics` gives `engine_calls`, one entry per `operation`, instead of
  `outbound_calls` by `target`; the Prometheus lines are `service_engine_calls_last_hour`,
  `service_engine_calls_failed_last_hour` and `service_engine_call_average_ms`, labelled by
  `operation`.

### Removed

- The table `operations.deleted_record` and `RETENTION_DELETED_RECORD_DAYS`. The service never
  wrote a mark there: it mirrors nothing, so no late message can bring back something deleted.
  The migration refuses to run if the table holds a row. Take the variable out of your
  configuration; left there, it is ignored.

### Fixed

- Engine: analysing a medium read its whole audio into memory, several times over, to find its
  speech: 849 MB more for an hour of audio, 2242 MB for three hours, and a medium of twelve hours
  (the longest the engine accepts) ran a 6 GiB engine out of memory. The voice detector now reads
  the cache in chunks of five minutes, with the same result to the bit: 187 MB for an hour, 258 MB
  for twelve hours.

- A fact nobody listens to no longer holds the outbox back. The broker returns such a message
  and the publisher tried it again every five seconds, for ever and ahead of the messages never
  sent, so with enough of them nothing else left the service. It now counts as published. An
  order whose receiver has no queue yet still waits in the outbox and is sent again every
  `OUTBOX_ORDER_RETRY_MS` (one minute).

## [1.0.0] - 2026-12-12

First version.

### Added

- HTTP API v1: ask for a transcription, list by status or by `reference`, read its status
  and history, read its result as JSON (with timed words on demand), WebVTT, SubRip or
  text, cancel it; languages, engine capacity, queue, metrics and health.
- Orders `transcribe_media` and `cancel_transcription` on the message bus, with the same
  body as the API, stored through an inbox so that a repeated delivery does nothing twice,
  and working in any order.
- Plan, windows and assembly as jobs on a PostgreSQL queue: windows of about ten minutes
  cut between silences, transcribed in parallel by any number of workers; a crash repeats
  at most the windows that were running.
- Speech engine in `engine/`: reads only the audio with ffmpeg from an address it checks
  again, finds speech, identifies the language of every region, transcribes each region
  with the model of its language in batches of similar length, admits work by memory and
  slots and answers `429` when full.
- A choice of speech models by configuration (`ENGINE_MODEL`): Cohere Transcribe 2.0 nano
  by default, the Whisper family from tiny to large-v3 and large-v3 turbo, NVIDIA Parakeet
  TDT 0.6B v3 and Canary 1B v2, and Rumble 2 Flash; a separate model to tell languages apart
  (`ENGINE_LANGUAGE_MODEL`), some languages sent to a second model
  (`ENGINE_LANGUAGE_ROUTES`) and a catalogue file for models of your own. Only the models
  picked are loaded, and the engine plans its work from the memory they need.
- Whisper models get every region of a language at once and join neighbouring regions
  into clips of up to 30 seconds, decoded together with their time marks; the language of
  each region is told from its first `LANGUAGE_SAMPLE_SECONDS` (10 by default), with all
  the regions of a call heard together.
- Media with several languages: languages found region by region, a main language and the
  list of all, segments that never mix two languages, and secondary languages without a
  model left out instead of failing the request.
- Events `language_detected`, `transcription_started`, `transcription_completed`,
  `transcription_failed`, `transcription_canceled` and `notification_generated`, written to
  an outbox in the same transaction as their change; a result larger than
  `EVENT_MAX_BYTES` is published in ordered parts with the fingerprint of the whole.
- Service keys kept as Argon2id fingerprints and rotated without restart; JWTs of a
  trusted issuer; scopes, with each requester seeing only its own transcriptions; rate
  limits; audit; media addresses checked against an allow list, private networks refused.
- Every call to the engine written to `operations.webservice_log`; retention of results,
  requests, jobs, messages and metrics.
- Docker images with a read-only root file system for the control plane and the engine,
  Docker Compose and Kubernetes manifests with network policies, OpenAPI and AsyncAPI
  contracts checked by the tests.
- Optional security of the messages, each part on its own: Ed25519 signatures of what the service publishes (`EVENT_SIGNING_KEY_FILE`), checks of what it takes (`EVENT_SIGNATURE_CHECK` `off`, `verify` or `require`, `EVENT_TRUSTED_KEYS_FILE`), sensitive fields sealed for their receiver with X25519 and AES-256-GCM (`EVENT_RECIPIENT_KEYS_FILE`, `EVENT_ENCRYPTION_KEY_FILE`, `EVENT_ENCRYPTION_CHECK`), and `keys --event-keys` to create the keys; TLS with `amqps://`. The address of `transcribe_media` may come sealed for the service.
