---
title: Troubleshooting
summary: Symptoms, their causes and what to do, for starting the service, asking, waiting, failed requests, results, events and capacity.
order: 110
---

Find the symptom in the tables, then read the short explanation below the table when there is one. Every code is also listed in [Errors](page:reference/errors).

## The service does not start

| Symptom | Cause | What to do |
|---|---|---|
| A process stops at once and prints a list of problems | A variable is missing or has a value that is not allowed. Each process checks only the variables it uses | Correct the variables listed. See [Environment variables](page:reference/environment-variables) |
| The API stops and asks for a way to authenticate | Neither `AUTH_KEYS_FILE` nor `AUTH_JWT_ISSUER` is set | Set at least one. See [Authentication](page:guides/authentication) |
| The API stops and asks for `AUTH_JWT_AUDIENCE` or for the keys of the issuer | `AUTH_JWT_ISSUER` is set without `AUTH_JWT_AUDIENCE`, or without `AUTH_JWT_JWKS_URL` or `AUTH_JWT_PUBLIC_KEY_FILE` | Set them |
| A process stops and says the engine token is too short | `ENGINE_TOKEN` or the content of `ENGINE_TOKEN_FILE` has fewer than 32 characters | Create a longer token, the same for the control plane and the engine |
| `docker compose up` stops with "set POSTGRES_PASSWORD" | The variable is required by the Compose file | Give it in the shell or in a `.env` file |
| The engine stops and lists the names of the models | `ENGINE_MODEL`, `ENGINE_LANGUAGE_MODEL` or a route names a model that is not in the catalogue | Use one of the names listed |
| The engine stops and says a model cannot identify languages | `ENGINE_LANGUAGE_MODEL` names a Parakeet, Canary or Rumble model | Name a Whisper model or Cohere Transcribe, or leave it empty |
| The engine stops and says `LANGUAGE_CANDIDATES` names a language it cannot identify and transcribe | The list holds a code that the language model does not know, or that no model transcribes | Use the codes the message lists, or leave the variable empty |
| The engine stops and says `ENGINE_LOOP_REPEATS` must be 0 or at least 2 | `ENGINE_LOOP_REPEATS=1`, which would take every word for a loop | Set `0` to turn the search off, or 2 or more; 10 by default |
| The engine does not become ready for minutes after the first start | It is downloading the weights of its models | Wait and read its log. It needs outbound access to Hugging Face the first time |
| `/health/ready` answers `503` | The API cannot reach the database | Check `DATABASE_URL` and the database |
| A process stops and says `EVENT_SIGNATURE_CHECK needs EVENT_TRUSTED_KEYS_FILE` or `EVENT_ENCRYPTION_CHECK needs EVENT_ENCRYPTION_KEY_FILE` | A check of the messages was turned on without the keys it needs | Set the file, or set the check back to `off` |
| A process stops and says that a key file `could not be read` | The file named by one of the `EVENT_*_FILE` variables does not exist, is not valid JSON, or holds a key of another kind, such as an X25519 key in `EVENT_SIGNING_KEY_FILE` | Check the path and the content. The message names the variable and the file |

## Calls to the API are refused

| Symptom | Cause | What to do |
|---|---|---|
| `401 unauthorized` | No `Authorization: Bearer` header; a key that is unknown, expired or disabled; a token that is expired, badly signed, of another issuer or audience | Check the credential |
| `401` just after adding a key to the file | The file is read again at most every `AUTH_KEYS_RELOAD_SECONDS` (30 seconds) | Wait and try again. If it persists, check the log: a file that is not valid JSON is ignored and the previous keys stay |
| `403 insufficient_scope` | The credential is valid but lacks the scope named in `detail` | Add the scope |
| `404 not_found` for a transcription that exists | It belongs to another identity | Use the credential that asked for it, or one with `transcriptions:read_all` |
| `409 request_uuid_taken` | Another identity already used that `request.uuid` | Choose another uuid |
| `409 request_uuid_expired` | That `request.uuid` belonged to a transcription past its retention | Ask with a new uuid |
| `400 invalid_request` | The body or a parameter does not match the contract; `detail` names the field. Fields that are not in the contract are refused | Correct the request |
| `422 media_host_not_allowed` | The address is not HTTPS, carries a user or password, is a private address, or its host is not in `MEDIA_ALLOWED_HOSTS` | Use an allowed address, or add the host to `MEDIA_ALLOWED_HOSTS` in the control plane and in the engine |
| `429 rate_limited` | More than `RATE_LIMIT_PER_MINUTE` requests in a minute from this identity | Slow down, or raise the limit |
| `503 engine_unavailable` on `/v1/languages` or `/v1/operations/engine` | The API cannot reach the engine, or the engine is still loading | Check the engine and `ENGINE_URL` |

## A transcription does not advance

| Symptom | Cause | What to do |
|---|---|---|
| It stays `queued` with `waiting_for: pipeline` | `WORKER_PIPELINE_REQUESTS` requests are already being worked on, or no worker runs | Normal during a peak. Otherwise check the workers and `GET /v1/operations/queue` |
| It stays `awaiting_media` | The requester has not answered `media_requested` with `provide_media` | Check the ordering service. After `MEDIA_REQUEST_ATTEMPTS` questions the request is rejected with `media_unreachable` |
| It stays `preparing` with `waiting_for: engine_lane` | The download and analysis lanes of the engine are busy with other media | Nothing; it goes on when a lane frees up |
| It stays `preparing` with `stage: reading` for long | The engine reads a long medium, or the host of the medium is slow. The download is stopped at `MEDIA_TIMEOUT_PER_SECOND` × length + `MEDIA_TIMEOUT_MARGIN_SECONDS`, and never later than `MEDIA_TIMEOUT_SECONDS` (one hour) | Wait, and read the log of the engine |
| It stays `prepared` or `transcribing` with `waiting_for: window_slot` or `engine_busy`, and `windows.done` grows slowly | The engine has fewer slots than the work needs | See [Deployment and sizing](page:guides/deployment-and-sizing) |
| `waiting_for: engine_outage` | The engine does not answer | Check the engine. The jobs wait without spending attempts; `notification_generated` (`engine_unavailable`) alerts after `ENGINE_UNAVAILABLE_GRACE_MS`, and after six hours of waiting the request fails with `engine_unavailable` |
| `waiting_for: operator` | The engine refuses the token of the service (`401` or `403`) | Make `ENGINE_TOKEN` or `ENGINE_TOKEN_FILE` agree in the control plane and in the engine. The jobs ask again every minute and go on by themselves |
| It stays `transcribing`, `windows.done` does not grow and `waiting_for` is `null` | A worker died holding the windows | Jobs of a dead worker are taken again after five minutes |
| Everything stopped for about five minutes after a restart, then went on | Jobs reserved by the process that died waited for their reservation to expire | Nothing; this is the designed recovery |
| The counter `speech_engine_refused_full_total` of the engine grows fast | Several workers share the engine, or the engine has fewer slots than it had when the worker last read them | Nothing breaks: the jobs wait without spending attempts. Give the engine more cores and memory to get more done |

### Why a busy engine is not a failure

When every slot is busy the engine answers `429` and the worker puts the job back in the queue for about two seconds. This does not count as an attempt, so a request does not fail because the engine was busy, unless it keeps waiting for more than the six hours the worker allows any wait. It only takes longer.

## A transcription failed

`failure.reason_code` of the request, or of the event `transcription_failed`, gives the cause, and `failure.side` says who has to act: `requester` when the status is `rejected` (the first six codes below), `service` when it is `failed` (the last four).

| `reason_code` | Cause | What to do |
|---|---|---|
| `media_host_not_allowed` | The address was refused: not HTTPS, credentials in it, a private address, or a host not allowed. Also when a redirection leads to an address that is not HTTPS, carries credentials or is private | Use an allowed address |
| `media_access_denied` | The host answered that access is not allowed or no longer allowed (`401`, `403` or `410`), typically an expired signature. A store that only serves certain referers also answers so: the engine sends the origin of the address it was given as `Referer`, and the store has to allow it | Ask again with a fresh address and a new `request.uuid` |
| `media_unreachable` | Nothing is at the address (`404`), or the host did not answer, or answered that it was down for a while (`502`, `503`, `504`), after several attempts | Check the address and the host |
| `media_unsupported` | The file has no audio track, or ffmpeg cannot decode it | Use another file |
| `media_too_long` | The medium is longer than `MAX_MEDIA_SECONDS` (12 hours) | Split the medium, or raise the limit in the engine |
| `language_unsupported` | The medium has speech, and no language found in it has a model. Usually the request stated languages the engine has no model for | State languages the engine transcribes (`GET /v1/languages`), or add a model or a route: [Choose a model](page:guides/choose-a-model) |
| `engine_unavailable` | The engine did not answer for longer than the six hours a job may wait, or it failed and the job ran out of attempts | Check the engine, then ask again with a new `request.uuid` |
| `engine_rejected` | The engine refused the call of the service as not valid (`400`, or `422` that may not be retried with a code of its own) | Read the log of the worker and of the engine; the control plane and the engine may be of different versions |
| `event_too_large` | The result cannot be cut into events of `EVENT_MAX_BYTES`; it is not tried again | Raise `EVENT_MAX_BYTES`, then ask again with a new `request.uuid` |
| `retries_exhausted` | A job failed `WORKER_MAX_ATTEMPTS` times for another reason, or the order of the request could not be applied | Read the `notification_generated` event and the log of the worker |

A rejected or failed request is never restarted. Ask again with a new `request.uuid`.

### An address accepted and then refused

The address is checked twice: by the control plane when the request arrives and by the engine when it reads the audio. `MEDIA_ALLOWED_HOSTS` must be the same in both. If the control plane accepts a host that the engine does not have in its list, the request is accepted with `201` and then rejected with `media_host_not_allowed`.

## The result is not what was expected

| Symptom | Cause | What to do |
|---|---|---|
| `409 result_not_ready` | The transcription is not `completed`: it is still being worked on, or it was rejected, failed or canceled | Read the status of the transcription |
| `410 result_expired` | More than `RESULT_RETENTION_HOURS` passed since it was completed | Ask for the transcription again |
| The result has no segments and `language` is `null` | The engine found no speech in the medium | Check that the medium has an audible voice |
| Part of the speech is missing and a language shows `transcribed: false` | That language has no model, so its regions were left out | Add a model or a route for it |
| A stretch of speech is missing and `transcript.review` lists it with `reason: repetition` | The speech model fell into a repetition loop there and kept writing the same word or phrase. The engine decoded the stretch again in two parts, it looped again, so the engine left those words out and kept the ones before and after them. The transcription is still `completed` | Listen to the stretch between `start_ms` and `end_ms` and write its text by hand if it matters. `speech_engine_loops_cut_total` counts these stretches, and `ENGINE_LOOP_REPEATS` sets how many repetitions make a loop. To try again, ask for the transcription with `transcript_mode: clean`, and if needed another `region_max_seconds` |
| `422 option_unsupported`, or a transcription `rejected` with it | The model of the engine cannot do `transcript_mode` or `region_max_seconds`: only Cohere Transcribe 2.0 writes `clean`, and each model takes pieces up to its own clip | Send one of the values in `allowed`, or leave the option out |
| The text is in the wrong language | Detection chose a close language, or the request stated a language the medium is not in | State the right languages in `options.languages` |
| A few phrases are written in a language nobody speaks in the medium, even in another alphabet | The choice of language was open and the model took noise or a mumbled phrase for that language | Set `LANGUAGE_CANDIDATES` in the engine to the languages of your media, or state them in `options.languages` |
| Short phrases in another language appear in the main language | Regions shorter than `LANGUAGE_MIN_SPAN_SECONDS` (4 seconds) take the language around them | Lower that variable in the engine; `0` switches the smoothing off |
| `words` is an empty list | The request did not ask for `word_timestamps` | Ask again with `options.word_timestamps: true` |
| Subtitle times are approximate | The model is `rumble-2-flash`, which does not time its words | Use a model that times words |
| Segments are too long or too short for your player | The defaults are 84 characters and 6 seconds | Set `options.segmentation` in the request, or `SEGMENT_MAX_CHARS` and `SEGMENT_MAX_SECONDS` in the service |

## Events and orders

| Symptom | Cause | What to do |
|---|---|---|
| No event arrives | `EVENTS_ENABLED` is `false`, the publisher does not run, or your queue is not bound to the right routing key | Check the three. Routing keys are `<EVENT_NAMESPACE>.<name>` |
| Events arrive late, all together | The publisher was down; events waited in the outbox | Nothing was lost. Check why the publisher stopped |
| An order has no effect | The subscriber does not run, the AMQP `type` property is not the routing key, or the body is not valid and was only logged | Check the log of the subscriber |
| `cancel_transcription` has no effect | The request had already ended: it stays as it ended, with its result, and no event answers | Nothing; to drop a result, simply do not use it |
| Orders pile up in `ORDER_DEAD_LETTER_QUEUE` (`<ORDER_QUEUE>.dead` by default) | They failed `ORDER_MAX_ATTEMPTS` times | Read the log of the subscriber for the cause, fix it and publish the orders again |
| `transcription_completed` arrives several times for one request | The result did not fit in one event and came in parts; or the bus delivered a message twice | Join the parts by `part.index`; ignore a message whose `uuid` you already processed |
| The fingerprint does not match | The segments were not joined in the order of `part.index`, a part is missing, or the JSON was not written in the canonical form | See [Read the result](page:guides/read-the-result#check-the-fingerprint) |
| Events seem out of order | No order between messages is agreed | Compare `fired_at` |
| The publisher or the subscriber cannot connect and logs a certificate error | `RABBITMQ_URL` uses `amqps://` and the certificate of the broker comes from a certificate authority the process does not trust, or names another host | Set `NODE_EXTRA_CA_CERTS` to the PEM file of that authority, and use in `RABBITMQ_URL` the host name the certificate names |

## Rejected messages

An order refused by the checks of its signature or of its sealed fields is acknowledged and never retried, so it does not reach `ORDER_DEAD_LETTER_QUEUE` and no event answers it: the requester of a rejected `transcribe_media` receives nothing. The only trace is a warning in the log of the subscriber, `Rejected the message <type> <id>: <reason>`. Find the reason in the table.

| Reason in the log | Cause | What to check |
|---|---|---|
| `it is not signed` | `EVENT_SIGNATURE_CHECK` is `require` and the order came without `x-signature-key` and `x-signature` | That the requester has `EVENT_SIGNING_KEY_FILE` set and was restarted. Use `verify` until every requester signs |
| `it is signed by an unknown key (<fingerprint>)` | The fingerprint is not among the keys of `EVENT_TRUSTED_KEYS_FILE` | That the public key of the requester is in the file and is the key it signs with now, both keys during a rotation, and that the subscriber was restarted after the file changed |
| `<name> may not sign <type>` | The key is trusted, but its `types` do not cover the type of the order | The `types` of its entry: orders to this service have types such as `transcription.transcribe_media`, not the namespace of the requester |
| `its signature by <name> does not hold` | The body, the type or the message id changed after signing, or the signature was computed over something else | That nothing changes the message between signing and sending, and that the signature covers the canonical JSON of `{"message_id", "payload", "type"}` with the AMQP `type` and `message_id` really sent |
| `a sealed field could not be opened: sealed for a key this service does not hold (<fingerprint>)` | The field was sealed with a public key whose private key is not in `EVENT_ENCRYPTION_KEY_FILE`, or that variable is empty | The entry of `transcription` in the recipient keys file of the requester. After a rotation, keep the old private key listed until no order sealed with it remains |
| `a sealed field could not be opened:` followed by another error | The sealed value was cut or changed, or it was sealed for another type of message or another field | That the requester seals `media.url` for the type `transcription.transcribe_media` and the path `media.url`, and that nothing rewrites the value on the way |
| `fields expected sealed came in clear: media.url` | `EVENT_ENCRYPTION_CHECK` is `require` and the address came in clear | That the requester has the entry of `transcription` in its `EVENT_RECIPIENT_KEYS_FILE` and was restarted. Use `off` until every requester seals |

If the orders of a requester seem to vanish, look for this warning first. [Security](page:concepts/security) explains each check.

## Memory and capacity

| Symptom | Cause | What to do |
|---|---|---|
| The engine has one slot on a large machine | The memory left after the weights fits only one transcription, or the container has few cores | Read `GET /v1/operations/engine`; give more memory or choose lighter models |
| The engine is killed for using too much memory | Slots, threads or batch were set by hand above what fits, or the memory figures of a model of your own catalogue are too low | Remove `ENGINE_SLOTS`, `ENGINE_THREADS_PER_SLOT` and `ENGINE_BATCH_SIZE`, lower `ENGINE_MEMORY_SHARE`, or correct `memory_mb` and `slot_memory_mb` |
| The engine is slow on a shared Kubernetes node | Without a processor limit the engine counts every core of the node and plans too many slots | Set a processor limit or `ENGINE_SLOTS` |
| The load of the node stays above its cores | The first line of the log of the engine, or `thread_budget` in `GET /v1/operations/engine`, gives more threads than cores: slots and downloads fixed by hand need more than the container has | Lower `ENGINE_SLOTS` or `ENGINE_DOWNLOADS`, or remove them so that the engine plans them |
| The first window in a routed language is slow | The routed model is loaded, and downloaded if needed, the first time its language arrives | Nothing; later windows do not pay that cost |
| The cache of the engine fills up | Many long media are worked on at once; audio takes about 115 MB per hour | Enlarge the cache (`TRANSCRIPTION_ENGINE_CACHE_SIZE` in Compose, the `cache` volume in Kubernetes) |

## Where to look next

| Need | Go to |
|---|---|
| Queue, metrics and logs | [Operations](page:guides/operations) |
| The full list of codes | [Errors](page:reference/errors) |
| How failures and restarts are handled | [How it works](page:concepts/how-it-works#failures-and-restarts) |
