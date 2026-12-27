---
title: Authentication
summary: How to create, rotate and revoke service keys, how to accept tokens of an identity provider, and which scope each operation needs.
order: 10
---

Every route of the API except the health routes needs a credential in the header `Authorization: Bearer <credential>`. The service accepts two kinds, and at least one must be configured or the API does not start:

| Kind | Configure with | Use it for |
|---|---|---|
| Service key | `AUTH_KEYS_FILE` | A client system that calls the API on its own: a back end, a script, a scheduled task |
| Token (JWT) | `AUTH_JWT_ISSUER` and the variables that go with it | Callers that already get tokens from an identity provider of your organisation |

Both can be active at the same time.

## Scopes

A *scope* is a named permission. A credential carries a list of scopes, and each operation asks for one.

| Scope | Allows |
|---|---|
| `transcriptions:read` | Read the own transcriptions, their results and the languages |
| `transcriptions:write` | Ask for and cancel transcriptions |
| `transcriptions:read_all` | Read the transcriptions of every requester, also those asked for by orders; not cancel them |
| `operations:read` | Read the queue, the metrics and the capacity of the engine |

| Operation | Scope |
|---|---|
| `POST /v1/transcriptions` | `transcriptions:write` |
| `DELETE /v1/transcriptions/{uuid}` | `transcriptions:write` |
| `GET /v1/transcriptions` | `transcriptions:read` |
| `GET /v1/transcriptions/{uuid}` | `transcriptions:read` |
| `GET /v1/transcriptions/{uuid}/result` | `transcriptions:read` |
| `GET /v1/languages` | `transcriptions:read` |
| `GET /v1/operations/engine` | `operations:read` |
| `GET /v1/operations/queue` | `operations:read` |
| `GET /v1/operations/metrics` | `operations:read` |
| `GET /health/live`, `GET /health/ready` | None |

Give each client only the scopes it needs. A system that sends media and reads its own results needs `transcriptions:read` and `transcriptions:write`; a monitoring system needs only `operations:read`.

## Service keys

A service key has the form `svk_<id>.<secret>`. The `id` names the client and is visible; the secret is 32 random bytes. The service never stores the key: the keys file holds only an Argon2id fingerprint of the secret, a value from which the secret cannot be worked back.

### Create a key

The image of the service contains a command that creates a key. It writes nothing anywhere; it only prints.

```bash
docker compose run --rm --no-deps --entrypoint node api dist/main.keys.js \
  --id ingest --scopes transcriptions:read,transcriptions:write --expires 2027-12-31T00:00:00Z
```

Without Compose, the same command with the image:

```bash
docker run --rm --entrypoint node ghcr.io/didactika/transcription-service:1.0.0 dist/main.keys.js \
  --id ingest --scopes transcriptions:read,transcriptions:write --expires 2027-12-31T00:00:00Z
```

| Argument | Required | Value |
|---|---|---|
| `--id` | Yes | Name of the key: letters, digits, `_` and `-`, at most 64 characters, starting with a letter or a digit |
| `--scopes` | Yes | Scopes separated by commas |
| `--expires` | No | A date, or a date and time with `Z` or an offset, in ISO 8601, after which the key stops working |

The output:

```text
Key (shown once, give it to whoever will use it):
svk_ingest.…

Entry for AUTH_KEYS_FILE:
{
  "id": "ingest",
  "hash": "$argon2id$…",
  "scopes": [
    "transcriptions:read",
    "transcriptions:write"
  ],
  "expires_at": "2027-12-31T00:00:00.000Z"
}
```

Give the key to whoever will use it, through a safe channel. It cannot be shown again.

### The keys file

`AUTH_KEYS_FILE` names a JSON file with one list, `keys`:

```json
{
  "keys": [
    {
      "id": "ingest",
      "hash": "$argon2id$…",
      "scopes": ["transcriptions:read", "transcriptions:write"],
      "expires_at": "2027-12-31T00:00:00.000Z"
    },
    {
      "id": "monitoring",
      "hash": "$argon2id$…",
      "scopes": ["operations:read"],
      "disabled": true
    }
  ]
}
```

| Field | Required | Meaning |
|---|---|---|
| `id` | Yes | The name in the key, between `svk_` and the dot |
| `hash` | Yes | The Argon2id fingerprint printed by the command |
| `scopes` | Yes | What the key may do |
| `expires_at` | No | The key is refused from this moment on |
| `disabled` | No | `true` refuses the key without removing its entry |

In the Compose setup the file is `secrets/keys.json`. In Kubernetes it is the key `keys.json` of the secret `transcription-service-keys`.

### Add, rotate and revoke without a restart

The service reads the file again when it has changed, checking at most every `AUTH_KEYS_RELOAD_SECONDS` (30 seconds by default). No process needs a restart.

| Task | Steps |
|---|---|
| Add a key | Create it and add its entry to the list |
| Rotate a key | Create a new key with another `id`, add its entry, move the client to the new key, then remove the old entry |
| Revoke a key | Remove its entry, or set `"disabled": true` |
| Limit a key in time | Create it with `--expires` |

A file that cannot be read as JSON does not take the service down: the keys read before stay in use and an error is written to the log. Correct the file and it is read again.

### Use a key

```bash
curl -H "authorization: Bearer svk_ingest.…" https://transcription.example.org/v1/transcriptions
```

## Tokens of an identity provider

A *JWT* (JSON Web Token) is a signed text in which an identity provider states who the caller is and what it may do. The service accepts the tokens of one issuer.

| Variable | Required | Meaning |
|---|---|---|
| `AUTH_JWT_ISSUER` | Yes | The issuer; must match the `iss` claim of the token |
| `AUTH_JWT_AUDIENCE` | Yes | The audience; must match the `aud` claim |
| `AUTH_JWT_JWKS_URL` | One of the two | Address where the issuer publishes its public keys (JWKS) |
| `AUTH_JWT_PUBLIC_KEY_FILE` | One of the two | File with the public key, as JWKS or PEM |
| `AUTH_JWT_ALGORITHMS` | No | Signature algorithms accepted. Default `RS256,PS256,ES256,EdDSA` |
| `AUTH_JWT_SCOPE_CLAIM` | No | Name of the claim that carries the scopes. Default `scope` |

A *claim* is one field of the token. A token is accepted when:

- its signature is valid for one of the public keys and one of the algorithms listed;
- `iss` and `aud` match the configuration;
- it has a subject (`sub`) and an expiry (`exp`), and it has not expired; a difference of up to 60 seconds between clocks is tolerated;
- the scope claim holds the scope the operation needs, either as one text with the scopes separated by spaces or as a list.

```json
{
  "iss": "https://id.example.org/",
  "aud": "transcription",
  "sub": "client-100001",
  "exp": 1797000000,
  "scope": "transcriptions:read transcriptions:write"
}
```

Unsigned tokens and tokens signed with a shared secret are never accepted, whatever `AUTH_JWT_ALGORITHMS` says.

## Who owns a request

The identity of a caller is the `id` of its key or the `sub` of its token. A request belongs to the identity that asked for it.

| Caller | Sees |
|---|---|
| The identity that asked | Its own requests |
| Another identity | `404 not_found`, as if the request did not exist |
| An identity with `transcriptions:read_all` | Every request, also those that arrived as orders; it cancels only its own |

A `request.uuid` already used by another identity answers `409 request_uuid_taken`.

## When access is refused

| Answer | Cause | What to do |
|---|---|---|
| `401 unauthorized` | No credential; a key that is unknown, expired or disabled; a token that is expired, badly signed or from another issuer | Check the header and the credential |
| `403 insufficient_scope` | The credential is valid but lacks the scope; `detail` names it | Add the scope to the key or to the token |
| `429 rate_limited` | More than `RATE_LIMIT_PER_MINUTE` requests in a minute from this identity (600 by default) | Slow down |

Every refusal is written to the audit log.
