---
title: Errors
summary: Every error code of the HTTP API and every reason a transcription fails, with what it means, whether asking again can work and what to do.
order: 40
---

The service reports problems in two ways. A call to the API that cannot be served answers with an HTTP error. A transcription that was accepted and later cannot be completed ends in the status `failed` with a reason. This page lists both.

## The shape of an HTTP error

Every error of the API is a body of type `application/problem+json`:

```json
{
  "type": "https://transcription.example.org/problems/media-host-not-allowed",
  "title": "Unprocessable request",
  "status": 422,
  "detail": "The host media.example.net is not in the list of allowed hosts.",
  "code": "media_host_not_allowed"
}
```

| Field | Meaning |
|---|---|
| `type` | An address that names the kind of problem: `PUBLIC_BASE_URL`, `/problems/` and the code with dashes |
| `title` | A short name of the HTTP status |
| `status` | The HTTP status |
| `detail` | A sentence for a person. Its wording may change; do not test it in a program |
| `code` | A stable code. Test this one |
| `allowed` | Only with `option_unsupported`: what may be sent instead, `{transcript_mode: [...], region_max_seconds: {min, max}}` |

An error never carries a stack trace or internal data.

## HTTP error codes

| Status | `code` | Meaning | Ask again? | What to do |
|---|---|---|---|---|
| 400 | `invalid_request` | The body, the path or a query parameter does not match the contract. A field that is not in the contract is refused too | No | Correct the request; `detail` names the field |
| 401 | `unauthorized` | No credential, or one that is not valid: unknown, expired or disabled key; expired or badly signed token | No | Send a valid service key or token |
| 403 | `insufficient_scope` | The credential is valid but lacks the scope of the operation | No | Use a credential with the scope named in `detail` |
| 404 | `not_found` | The transcription does not exist, or belongs to another requester; or the route does not exist | No | Check the `uuid` and the credential |
| 405 | `method_not_allowed` | The route does not accept that HTTP method | No | Use the method of the contract |
| 409 | `request_uuid_taken` | Another requester already used this `request.uuid` | No | Choose another uuid |
| 409 | `request_uuid_expired` | This `request.uuid` belonged to a transcription past its retention | No | Ask with a new uuid |
| 409 | `result_not_ready` | The transcription is not completed, so it has no result | Later | Wait until the status is `completed`. A rejected, failed or canceled transcription never has a result |
| 410 | `result_expired` | The result has passed its retention and was deleted | No | Ask for the transcription again with a new `request.uuid` |
| 413 | `payload_too_large` | The body is larger than `BODY_LIMIT_BYTES` | No | Send a smaller body |
| 415 | `unsupported_media_type` | The body is not sent as `application/json` | No | Set the `content-type` header |
| 422 | `media_host_not_allowed` | The address of the medium may not be read: not HTTPS, credentials in it, a private address, or a host that is not in `MEDIA_ALLOWED_HOSTS` | No | Use an allowed address |
| 422 | `option_unsupported` | The model of the engine cannot do the options: a `clean` transcript of a model that writes `verbatim` only, or a `region_max_seconds` outside the clip of the model | No | Send one of the values of `allowed` |
| 429 | `rate_limited` | Too many requests from this identity, or too many failed authentications from this address, in a minute | Later | Slow down and try again |
| 500 | `internal_error` | The service failed in a way it did not foresee | Later | Try again; if it persists, the operators should read the log |
| 503 | `engine_unavailable` | The speech engine does not answer now. Only on `GET /v1/languages` and `GET /v1/operations/engine` | Later | Try again; the engine may be loading its models |

An HTTP error for which the service has no code of its own carries the code `http_error`.

`GET /health/ready` answers `503` with its own body, `{"status": "unavailable", …}`, when the database does not answer.

## Reasons a transcription fails

A rejected or failed transcription carries a `failure` object, in `GET /v1/transcriptions/{uuid}` and in the event `transcription_failed`:

```json
{
  "reason_code": "media_access_denied",
  "message": "The address no longer gives access",
  "retryable": true,
  "attempts": 1,
  "side": "requester"
}
```

| Field | Meaning |
|---|---|
| `reason_code` | A stable code, from the table below |
| `message` | A sentence for a person |
| `retryable` | Whether asking again, with a new `request.uuid` and if needed a new address, can work |
| `attempts` | How many times the failing job was tried |
| `side` | Who has to act: `requester` when the status is `rejected`, `service` when it is `failed` |

The first seven codes below are on the side of the requester (the address, the medium, its languages, its options) and leave the transcription `rejected`; the last four are on the side of the service and leave it `failed`. The service never restarts a rejected or failed transcription. "Ask again" always means a new request with a new `request.uuid`.

| `reason_code` | Meaning | Ask again? | What to do |
|---|---|---|---|
| `media_host_not_allowed` | The address was refused when the request arrived as an order, or when the engine checked it: not HTTPS, credentials, a private address after resolving the name, a host not allowed, or a redirection to an address that is not HTTPS, carries credentials or is private | No | Use an allowed address. Make sure `MEDIA_ALLOWED_HOSTS` is the same in the control plane and in the engine |
| `media_access_denied` | The host answered `401`, `403` or `410`, before or while the engine read the medium: the address does not give access, or no longer does, for example because its signature or its read grant expired or was revoked | Yes | Ask again with a fresh address |
| `media_unreachable` | Nothing is at the address (`404`), or the host could not be reached, answered a passing error (`502`, `503` with its `Retry-After`, `504`, `429`) or did not answer in time after several attempts | Only when the cause was passing | Check the address and the host |
| `media_unsupported` | The file has no audio track, or ffmpeg cannot decode it | No | Use another file |
| `media_too_long` | The medium is longer than `MAX_MEDIA_SECONDS` of the engine, 12 hours by default | No | Split the medium |
| `language_unsupported` | The medium has speech and no language found in it has a model. A secondary language without a model does not fail the request: its speech is left out and it is listed with `transcribed: false` | No | State languages the service transcribes, or add a model for the language |
| `option_unsupported` | The model of the engine cannot do the options of the request: a `clean` transcript of a model that writes `verbatim` only, or (through the API, when the engine could not check it first) a `region_max_seconds` outside its clip. The engine refuses it before it reads the medium | No | Ask again without the option, or with a value the model takes |
| `engine_unavailable` | The engine did not answer for longer than the six hours a job may wait, or it failed until a job ran out of attempts | Yes | Ask again later. The operators received `notification_generated` |
| `engine_rejected` | The engine refused the call of the service as not valid: `400`, or `422` that may not be retried with a code that is not one of these | No | Tell the operators: the control plane and the engine may not agree |
| `event_too_large` | The result cannot be cut into events of `EVENT_MAX_BYTES`. Failed once, not tried again | No | Ask the operators to raise `EVENT_MAX_BYTES` |
| `retries_exhausted` | A job failed `WORKER_MAX_ATTEMPTS` times for another reason, or the order of the request could not be applied | Yes | Ask again later. The operators received `notification_generated` |

## What is tried again by the service

Before a request fails, the service itself tries again what can pass:

| Situation | What the service does |
|---|---|
| The engine is full (`429`) | Waits the time the engine asks, about two seconds, and tries again. No attempt is spent; only a job still waiting after six hours fails its request |
| The engine does not answer (no connection, `502`, `503`, `504`) | Waits without spending attempts as long as it lasts. After `ENGINE_UNAVAILABLE_GRACE_MS` the operators receive `notification_generated` (`engine_unavailable`); after six hours of waiting the request fails with `engine_unavailable` |
| The engine refuses the token of the service (`401`, `403`) | Waits for an operator and asks again every minute, without spending attempts and without failing the request. The operators receive `notification_generated` (`engine_unauthorized`) |
| The engine answers with another server error, or takes longer than `ENGINE_TIMEOUT_MS` without a byte or `ENGINE_CALL_DEADLINE_MS` in all | Tries the job again later, each time after a longer wait, from 2 seconds up to 15 minutes, spending an attempt |
| The host of the medium does not answer in time | Tries the job again later |
| The engine lost the audio of a medium, for example after a restart | Reads the medium again, then transcribes. No attempt is spent |
| The address is refused, access is denied, the file has no audio, the medium is too long, no language has a model | Rejects the request at once: trying again would give the same answer |
| The engine refuses the call as not valid (`400`, or `422` that may not be retried) | Ends the request at once, with the code of the engine or `engine_rejected` |
| The result does not fit in events of `EVENT_MAX_BYTES` | Fails the request once with `event_too_large` |

## Codes between the control plane and the engine

These codes appear only in logs and in the table `operations.engine_call`. A requester never receives them.

| Code | Meaning |
|---|---|
| `engine_full` | Every slot is busy; answered with `429` and `Retry-After` |
| `media_not_found` | The engine does not hold the audio of that medium, or it was released |
| `engine_error` | The engine failed in a way it did not foresee |
| `loading` | The engine has not finished loading its models |
| `unauthorized` | The token of the call is missing or wrong; answered with `401` |
| `invalid_request` | The call is not valid; answered with `400` |
| `option_unsupported` | A model of the request cannot do its options; answered with `422` and `allowed`. The API turns it into its own `422 option_unsupported`; a job ends the request with it |
| `client_gone` | The caller hung up, so the engine stopped the work: ffprobe and ffmpeg are stopped, the partial audio is deleted and the lanes are freed. Counted in `speech_engine_abandoned_total`, not as a failure |

## Orders that cannot be processed

An order does not get an HTTP answer. What happens to a bad order:

| Situation | Result |
|---|---|
| The body does not follow the contract | The order is acknowledged and written to the log of the subscriber. No event is published |
| The address of the medium may not be read | The request is stored as failed and `transcription_failed` is published with `media_host_not_allowed` and `attempts: 0` |
| Processing fails for a passing reason | The order is tried again after `ORDER_RETRY_DELAY_MS`, up to `ORDER_MAX_ATTEMPTS` times, then moved to the queue `ORDER_DEAD_LETTER_QUEUE` (`<ORDER_QUEUE>.dead` by default) |
