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
| `transcriptions:read_all` | Read the transcriptions of every requester, also those asked for by orders; not cancel them |
| `operations:read` | Read the queue, the metrics and the capacity of the engine |

| Situation | Answer |
|---|---|
| No credential, or one that is not valid | `401 unauthorized` |
| A valid credential without the scope the operation needs | `403 insufficient_scope` |
| More than `RATE_LIMIT_PER_MINUTE` requests in a minute from one identity | `429 rate_limited` |
| More than `RATE_LIMIT_PER_MINUTE` failed authentications in a minute from one address | `429 rate_limited` for every request of that address until the minute ends, before any credential is checked |

Every refusal is written to the audit log of the service, and so is every transcription asked for or canceled through the API, with the identity that did it. The audit log holds no content and no credentials.

Tokens are accepted only with asymmetric signatures (`RS256`, `PS256`, `ES256`, `EdDSA` by default). A token without signature, or signed with a shared secret, is never accepted.

[Authentication](page:guides/authentication) shows how to create keys and configure tokens.

## Who sees what

A request belongs to the identity that asked for it. Another identity that asks for it gets `404 not_found`, exactly as if it did not exist, so that nobody can find out which identifiers are in use.

Only an identity with `transcriptions:read_all` reads the requests of every requester, including those that arrived as orders from the message bus. It reads them, nothing more: canceling a request of another requester answers `404 not_found`, and asking with its `request.uuid` answers `409 request_uuid_taken`.

Each identity has its own budget of `RATE_LIMIT_PER_MINUTE` requests a minute, also when several call from one address. The limit is kept by each replica of the API.

## Which addresses are read

Letting a service fetch any address it is given is dangerous: a caller could make it read internal systems. The service therefore checks every media address, twice.

**When the request arrives**, the control plane refuses with `422 media_host_not_allowed` an address that:

- is not HTTPS;
- carries a user or a password;
- names a private address or the local machine;
- has a host that is not in `MEDIA_ALLOWED_HOSTS`, when that list is not empty.

**When the audio is read**, the engine checks again, with what only it can know:

- it resolves the name of the host, and every address the name gives must be public;
- it follows at most five redirections, and each new address must be HTTPS, without credentials and public. `MEDIA_ALLOWED_HOSTS` is not asked of them: the list names who may hand a medium over, and an allowed host, such as a media provider, may redirect to wherever it keeps the content;
- it says where it comes from in every request for a medium, with a `Referer` that holds only the origin of the address it was given (`https://media.example.org/`), never its path or its query. A store that refuses requests that come from nowhere, as a CDN that blocks direct access does, then serves what that address led to;
- it lets ffmpeg use only the network and file protocols needed to read a medium over HTTPS.

Set `MEDIA_ALLOWED_HOSTS` in the control plane and in the engine to the hosts that hand your media over: the host of the addresses in the requests, not the storage behind it. With the list empty, any public host is read.

> [!WARNING]
> `ALLOW_PRIVATE_NETWORKS=true` switches off the refusal of HTTP and of private addresses. It exists for tests and closed networks. Do not set it in a service that takes addresses from systems you do not fully control.

## What is kept and what is forgotten

| Data | Kept |
|---|---|
| The address of the medium | Until the request is completed, rejected, failed or canceled. Then it is erased and only its host stays. The API never shows the address |
| The audio | In the cache of the engine while the request is worked on. Deleted when the request ends, and in any case after `ENGINE_CACHE_TTL_SECONDS` without use |
| The video | Never downloaded; the engine reads only the audio |
| The words of each window | Until the result is assembled, or the request is rejected, fails or is canceled |
| The result | `RESULT_RETENTION_HOURS` after it was completed; a cancellation does not shorten it. The timed words are part of it only when the request asked for `word_timestamps` |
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
| The private keys of the messages | `EVENT_SIGNING_KEY_FILE` and `EVENT_ENCRYPTION_KEY_FILE`, files from a secret of the platform. The public keys in `EVENT_TRUSTED_KEYS_FILE` and `EVENT_RECIPIENT_KEYS_FILE` are not secret |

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

## Securing the messages

Orders and events travel through the message bus. Whoever can publish on the exchange could send an order in the name of another system, and whoever can read the traffic or a queue could read what a message carries. Four layers deal with that. Every one is optional and off by default, and each one is turned on by itself, so they can be adopted one system at a time.

| Layer | Protects against | How to turn it on |
|---|---|---|
| TLS to the broker | Someone on the network reading or changing messages between a process and the broker | `RABBITMQ_URL=amqps://…`, and `NODE_EXTRA_CA_CERTS` when the certificate of the broker comes from a private certificate authority |
| Signatures | A message forged or changed by someone who can publish on the exchange or reach the broker; a system sending a type of message it should not send | `EVENT_SIGNING_KEY_FILE` in the sender; `EVENT_SIGNATURE_CHECK` and `EVENT_TRUSTED_KEYS_FILE` in the receiver |
| Sealed fields | Anyone but the receiver reading a sensitive field: other consumers, the administrators of the broker, its logs and its stored copies | `EVENT_RECIPIENT_KEYS_FILE` in the sender; `EVENT_ENCRYPTION_KEY_FILE` in the receiver |
| Fields refused in clear | A sender that forgot to seal a field the receiver expects sealed | `EVENT_ENCRYPTION_CHECK=require` in the receiver |

TLS protects the messages only on the way. Signatures and sealed fields stay with the message, also inside the broker and its queues.

### Signatures

A *signature* proves who wrote a message and that nobody changed it. The service uses *Ed25519*: the sender keeps a private key and gives every receiver the matching public key. The signature covers the type of the message, which is its routing key, its message id and its whole body, written as canonical JSON (keys sorted, no spaces). Any change to the body makes it fail, and a signed body cannot be reused under another type.

When `EVENT_SIGNING_KEY_FILE` is set, the service signs every message it writes to its outbox, and the publisher sends the signature with it in two headers: `x-signature-key`, the fingerprint of the key, and `x-signature`. Each key of `EVENT_TRUSTED_KEYS_FILE` lists in `types` the message types it may sign, so a system with a valid key still cannot sign the messages of another.

| `EVENT_SIGNATURE_CHECK` | Unsigned order | Order signed by a trusted key allowed for its type | Unknown key, key not allowed for the type, or signature that does not hold |
|---|---|---|---|
| `off` | Taken | Taken | Taken |
| `verify` | Taken | Taken | Rejected |
| `require` | Rejected | Taken | Rejected |

`verify` is meant for the time while the requesters start signing; switch to `require` once all of them do.

### Sealed fields

Some fields must be readable only by their receiver. In this service that is `media.url` of the order `transcribe_media`: an address that grants access to a file for a while, so whoever reads it can download the medium. A requester that has the public key of this service seals it; only this service holds the private key that opens it.

A sealed field is a text of the form `sealed:v1:<fingerprint>:<data>`. The sender agrees a key with the receiver through *X25519*, with a new key pair for every value, derives an encryption key from it with *HKDF-SHA256* and encrypts the value with *AES-256-GCM*, which also detects any change. The type of the message and the path of the field are bound to the result, so a sealed value cannot be moved to another field or another message. The fingerprint names the key that opens it.

The subscriber opens every sealed field before it processes the order; from then on the address is handled like any other: it is checked against `MEDIA_ALLOWED_HOSTS` and erased when the request ends. With `EVENT_ENCRYPTION_CHECK=require` an order whose `media.url` comes in clear is rejected. The API is not affected: its requests travel over HTTPS and are protected by its credentials.

### Keys and rotation

Every key is named by its *fingerprint*: the first 16 bytes of the SHA-256 of its raw public key, written as 32 hexadecimal characters. A receiver finds the key of a message by that fingerprint, so several keys can be valid at once and a key is rotated without stopping the traffic. The files are read only when a process starts: after changing one, restart the processes that read it.

| Key | How to rotate it |
|---|---|
| The signing key of this service | Add the new public key to the `EVENT_TRUSTED_KEYS_FILE` of every consumer, next to the old one, and restart them. Then point `EVENT_SIGNING_KEY_FILE` at the new private key and restart `api`, `worker` and `subscriber`. Remove the old public key once the outbox holds no message signed with it |
| The encryption key of this service | Add the new private key to `EVENT_ENCRYPTION_KEY_FILE`, next to the old one, and restart the processes. Then replace the public key of `transcription` in the `EVENT_RECIPIENT_KEYS_FILE` of every requester and restart them. Remove the old private key once no order sealed with it is left in the queues |
| The key of a requester | The requester follows the first row; this service lists its new public key next to the old one in `EVENT_TRUSTED_KEYS_FILE` |

[Events and orders](page:guides/events-and-orders) shows how to create the keys and where each part goes.

### A rejected message

A message refused by any of these checks is acknowledged, written to the log of the subscriber as a warning with its type, its id and the reason, and never retried: trying again would not make it trustworthy. It does not go to the queue `ORDER_DEAD_LETTER_QUEUE`, and the service neither stores nor publishes anything for it, so the requester of a rejected `transcribe_media` receives no event. [Troubleshooting](page:guides/troubleshooting) lists every reason and what to check.

### Users on RabbitMQ

Give every service its own user on the broker, never a shared one, with permissions limited to what it uses:

| Permission | What the service needs |
|---|---|
| Configure | The exchange `EVENT_EXCHANGE` and its own queues, `ORDER_QUEUE`, `ORDER_RETRY_QUEUE` and `ORDER_DEAD_LETTER_QUEUE`: the publisher and the subscriber declare them when they start |
| Write | The exchange, to publish its events, and its own queues, to move an order to `ORDER_RETRY_QUEUE` or `ORDER_DEAD_LETTER_QUEUE` |
| Read | Its own queues, and the exchange, to bind the order queue to it |
| Topic permissions on the exchange | Publish only routing keys of its namespace, `transcription.*`, and bind only to them |

For example, with the default names:

```bash
rabbitmqctl add_user transcription '<password>'
rabbitmqctl set_permissions -p <vhost> transcription '^(events|transcription\.orders.*)$' '^(events|transcription\.orders.*)$' '^(events|transcription\.orders.*)$'
rabbitmqctl set_topic_permissions -p <vhost> transcription events '^transcription\.' '^transcription\.'
```

A requester needs, in turn, the right to publish the routing keys of the orders it sends, such as `transcription.transcribe_media`. Permissions on the broker limit who may publish; signatures prove who did, even when a user has more rights than it should.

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
