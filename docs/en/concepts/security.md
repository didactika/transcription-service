---
title: Security
summary: How the service decides who may ask, which media addresses it reads, what it keeps and forgets, and how its processes are isolated from the network.
order: 50
---

The service reads files from addresses other systems give it and runs heavy work on them. Its security rests on four ideas: every caller is identified, every address is checked twice, as little as possible is kept, and the engine is unreachable from outside.

## Who may ask

Every route of the API needs a *credential* in the header `Authorization: Bearer`. The only exceptions are the two health routes. There are two kinds of credential.

| Credential | What it is | Where it is checked |
|---|---|---|
| Service key | A random secret created for one client system, in the form `svk_<id>.<secret>` | Against the file `AUTH_KEYS_FILE`, which holds only an Argon2id fingerprint of each key, never the key |
| Token | A JWT, a signed statement issued by an identity provider you trust | Signature, issuer, audience and expiry, with the public keys of the issuer |

*Argon2id* is a function that turns a secret into a fingerprint that is slow to compute on purpose, so that someone who steals the file cannot find the keys by trying many.

Both kinds give the caller an *identity* and a list of *scopes*. A scope is a named permission; each operation asks for one.

| Scope | Allows |
|---|---|
| `transcriptions:read` | Read the own transcriptions, their results and the languages |
| `transcriptions:write` | Ask for and cancel transcriptions |
| `transcriptions:read_all` | Read the transcriptions of every requester, also those asked for by orders |
| `operations:read` | Read the queue, the metrics and the capacity of the engine |

| Situation | Answer |
|---|---|
| No credential, or one that is not valid | `401 unauthorized` |
| A valid credential without the scope the operation needs | `403 insufficient_scope` |
| More than `RATE_LIMIT_PER_MINUTE` requests in a minute from one identity | `429 rate_limited` |

Every refusal is written to the audit log of the service, and so is every transcription asked for or canceled through the API, with the identity that did it. The audit log holds no content and no credentials.

Tokens are accepted only with asymmetric signatures (`RS256`, `PS256`, `ES256`, `EdDSA` by default). A token without signature, or signed with a shared secret, is never accepted.

[Authentication](page:guides/authentication) shows how to create keys and configure tokens.

## Who sees what

A request belongs to the identity that asked for it. Another identity that asks for it gets `404 not_found`, exactly as if it did not exist, so that nobody can find out which identifiers are in use.

Only an identity with `transcriptions:read_all` reads the requests of every requester, including those that arrived as orders from the message bus.

## Which addresses are read

Letting a service fetch any address it is given is dangerous: a caller could make it read internal systems. The service therefore checks every media address, twice.

**When the request arrives**, the control plane refuses with `422 media_host_not_allowed` an address that:

- is not HTTPS;
- carries a user or a password;
- names a private address or the local machine;
- has a host that is not in `MEDIA_ALLOWED_HOSTS`, when that list is not empty.

**When the audio is read**, the engine checks again, with what only it can know:

- it resolves the name of the host, and every address the name gives must be public;
- it follows at most five redirections and checks each new address in the same way;
- it lets ffmpeg use only the network and file protocols needed to read a medium over HTTPS.

Set `MEDIA_ALLOWED_HOSTS` in the control plane and in the engine to the hosts your media really come from. With the list empty, any public host is read.

> [!WARNING]
> `ALLOW_PRIVATE_NETWORKS=true` switches off the refusal of HTTP and of private addresses. It exists for tests and closed networks. Do not set it in a service that takes addresses from systems you do not fully control.

## What is kept and what is forgotten

| Data | Kept |
|---|---|
| The address of the medium | Until the request is completed, failed or canceled. Then it is erased and only its host stays. The API never shows the address |
| The audio | In the cache of the engine while the request is worked on. Deleted when the request ends, and in any case after `ENGINE_CACHE_TTL_SECONDS` without use |
| The video | Never downloaded; the engine reads only the audio |
| The words of each window | Until the result is assembled or the request is canceled |
| The result | `RESULT_RETENTION_HOURS` after it was completed, or until the request is canceled. The timed words are part of it only when the request asked for `word_timestamps` |
| The request and its history | `RETENTION_REQUEST_DAYS` after it finished |
| The audit log | `RETENTION_AUDIT_DAYS` |

Events name a request only by its `uuid` and its `reference`. The address never travels in an event, and timed words never do either.

`request.reference` is free text of the requester that is given back in every answer and event. It must not carry secrets or personal data.

## Secrets

| Secret | How it is given |
|---|---|
| The service keys | Only their fingerprints, in `AUTH_KEYS_FILE`. A key is shown once, when it is created |
| The token shared with the engine | `ENGINE_TOKEN_FILE` (a file, preferred) or `ENGINE_TOKEN`, at least 32 characters, the same on both sides |
| The database and message bus addresses | `DATABASE_URL` and `RABBITMQ_URL`, from a secret of the platform |

The engine compares the token in constant time, which means the time the comparison takes gives no hint about the right value.

## Network

The pieces of the service need very few paths between them.

| Piece | Accepts connections from | Connects to |
|---|---|---|
| `api` | Clients, on its port (3000 by default) | Database, engine |
| `worker` | Nobody | Database, engine |
| `subscriber` | Nobody | Database, message bus |
| `publisher` | Nobody | Database, message bus |
| Engine | Only `api` and `worker`, on port 8090, with the token | The hosts of the media |

The engine has no public port. In the Compose file it publishes none; in the Kubernetes manifests a network policy lets only the pods of the API and of the workers reach it, and another lets nothing reach the worker, the subscriber and the publisher.

In the Kubernetes manifests the API accepts connections from the pods of its own namespace and from the namespace named `ingress`. Put a reverse proxy that ends TLS in front of it, and set `TRUST_PROXY=true` so that the service reads the address of the client from the headers the proxy adds.

## Hardening of the containers

Every container of the provided manifests runs:

- as a user that is not root;
- with a read-only root file system;
- without Linux capabilities and without the right to gain new privileges.

The Kubernetes manifests add the default seccomp profile and a service account without a token.

## What the API answers

- Errors are `application/problem+json` bodies with a stable `code`. They never carry a stack trace or internal data.
- No identifier of the database is ever returned; every identifier is a `uuid`.
- A body with a field that is not in the contract is rejected with `400 invalid_request`.
- Every answer carries `cache-control: no-store`, `x-content-type-options: nosniff`, `referrer-policy: no-referrer` and a content security policy that allows nothing.
- Access from web pages of other origins (CORS) is off unless `CORS_ORIGINS` lists the origins allowed.
