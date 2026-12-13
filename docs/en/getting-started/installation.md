---
title: Installation
summary: Requirements and the steps to run the service with Docker Compose or Kubernetes, check that it works and update it.
order: 20
---

This page takes you from the repository to a running service. The first part uses Docker Compose on one machine. The second part covers Kubernetes.

## Requirements

| What | Why |
|---|---|
| Docker with Docker Compose, or a Kubernetes cluster with `kubectl` | The service is delivered as container images |
| Memory for the engine | The Compose file limits the engine to 16 GB and the Kubernetes base to 16 GiB. The default model needs about 2 GiB for its weights plus about 0.75 GiB for each piece of work it runs at once. A smaller model fits in less: see [Choose a model](page:guides/choose-a-model) |
| Cores for the engine | The engine uses up to four threads for each piece of work it runs at once, so more cores mean more work in parallel. The Kubernetes base asks for 4 cores |
| Disk for the engine | A volume for the weights of the models (the Kubernetes base claims 20 Gi) and a temporary space for the audio being transcribed, about 115 MB per hour of audio (20 GB by default) |
| PostgreSQL | The Compose file starts PostgreSQL 17. In Kubernetes you provide the database |
| RabbitMQ | Only when you use orders and events. The Compose file starts RabbitMQ 4 with the `events` profile |
| Outbound network from the engine | To read the media, and to download the weights from Hugging Face the first time it starts |
| `openssl` | To create the token shared between the control plane and the engine |

No graphics card is needed: the engine runs on the processor.

## Docker Compose

All the commands run from `etc/compose` in the repository.

### 1. Create the configuration files

```bash
cd etc/compose
cp transcription-service.env.example transcription-service.env
cp engine.env.example engine.env
```

| File | What it is for |
|---|---|
| `transcription-service.env` | The variables of the four processes of the control plane: database, address of the engine, allowed hosts, events |
| `engine.env` | The variables of the engine: allowed hosts, model, memory share |

Open both files and set `MEDIA_ALLOWED_HOSTS` to the hosts your media come from, separated by commas. The value must be the same in both files, because the control plane checks the address when the request arrives and the engine checks it again when it reads the audio. An empty value allows any public host.

Every variable is explained in [Environment variables](page:reference/environment-variables).

### 2. Create the secrets

```bash
mkdir -p secrets
openssl rand -hex 32 > secrets/engine-token
```

The `secrets` folder is mounted read-only into the containers. `secrets/engine-token` is the token the control plane sends to the engine on every call; it must be at least 32 characters long.

### 3. Create the first service key

A *service key* is the credential a client sends to the API. This command creates one that may do everything:

```bash
docker compose run --rm --no-deps --entrypoint node api dist/main.keys.js \
  --id admin --scopes transcriptions:read,transcriptions:write,operations:read
```

It prints two things: the key, shown only this once, and an entry for the keys file, which holds only a fingerprint of the key.

```text
Key (shown once, give it to whoever will use it):
svk_admin.…

Entry for AUTH_KEYS_FILE:
{
  "id": "admin",
  "hash": "$argon2id$…",
  "scopes": ["transcriptions:read", "transcriptions:write", "operations:read"]
}
```

Keep the key in a safe place. Write the entry into `secrets/keys.json` inside a `keys` list:

```json
{
  "keys": [
    {
      "id": "admin",
      "hash": "$argon2id$…",
      "scopes": ["transcriptions:read", "transcriptions:write", "operations:read"]
    }
  ]
}
```

[Authentication](page:guides/authentication) explains scopes, expiry dates and how to rotate keys.

### 4. Start the service

```bash
POSTGRES_PASSWORD=change-me docker compose up -d
```

`POSTGRES_PASSWORD` is the password of the PostgreSQL container and is required. It must match the password inside `DATABASE_URL` in `transcription-service.env`.

The command starts, in this order:

| Container | What it does |
|---|---|
| `postgres` | The database, with its data in the `postgres-data` volume |
| `migrate` | Applies the database migrations and ends |
| `api` | The HTTP API on port 3000 of the host |
| `worker` | The background work |
| `engine` | The speech engine, with the weights in the `models` volume |

The first time the engine starts it downloads the weights of its model, at the exact revision of its catalogue, into the `models` volume. The engine reports ready only when the model is loaded.

To use orders and events, set `EVENTS_ENABLED=true` in `transcription-service.env` and add the `events` profile, which also starts RabbitMQ, the subscriber and the publisher:

```bash
POSTGRES_PASSWORD=change-me docker compose --profile events up -d
```

### 5. Check that it runs

```bash
curl http://localhost:3000/health/ready
```

```json
{ "status": "ok", "checks": { "database": "ok" } }
```

Then ask the engine what it loaded, with the key created in step 3:

```bash
curl -H "authorization: Bearer svk_admin.…" http://localhost:3000/v1/operations/engine
```

The answer lists the slots, the threads and the models. A `503` with the code `engine_unavailable` means the engine is still loading its model; `docker compose logs engine` shows the progress.

Continue with [First request](page:getting-started/first-request).

### Settings of the Compose file

These variables are read by Docker Compose itself, from the shell or from a `.env` file next to `docker-compose.yaml`.

| Variable | Default | What |
|---|---|---|
| `POSTGRES_PASSWORD` | none, required | Password of the PostgreSQL container |
| `RABBITMQ_PASSWORD` | `change-me` | Password of the RabbitMQ container |
| `TRANSCRIPTION_PORT` | `3000` | Port of the host where the API listens |
| `TRANSCRIPTION_ENGINE_MEMORY` | `16g` | Memory limit of the engine container. The engine plans its work from this limit |
| `TRANSCRIPTION_ENGINE_CACHE_SIZE` | `20g` | Size of the temporary space of the engine, where the audio being transcribed is kept |
| `TRANSCRIPTION_IMAGE`, `TRANSCRIPTION_MIGRATE_IMAGE`, `TRANSCRIPTION_ENGINE_IMAGE` | version `1.0.0` | The three images |
| `TRANSCRIPTION_ENV_FILE`, `TRANSCRIPTION_ENGINE_ENV_FILE` | `./transcription-service.env`, `./engine.env` | The two configuration files |

## Kubernetes

`etc/kubernetes/base` holds the manifests, written for Kustomize. `etc/kubernetes/overlays/example` is an overlay to copy and adapt.

| Manifest of the base | What it creates |
|---|---|
| `api-deployment.yaml`, `api-service.yaml` | Two copies of the API and its service on port 80 |
| `worker-deployment.yaml` | One worker |
| `subscriber-deployment.yaml`, `publisher-deployment.yaml` | One subscriber and one publisher |
| `engine-deployment.yaml`, `engine-service.yaml` | One engine, reachable only inside the cluster on port 8090 |
| `models-claim.yaml` | A volume claim of 20 Gi for the weights |
| `migrate-job.yaml` | The job that applies the database migrations |
| `network-policy.yaml` | Who may reach what: see [Security](page:concepts/security#network) |
| `pod-disruption-budget.yaml` | At least one API pod stays up during maintenance |
| `service-account.yaml` | A service account without an API token mounted |

### 1. Prepare the overlay

The base expects three secrets. The example overlay builds them from files you create next to it:

| Secret | File of the overlay | Content |
|---|---|---|
| `transcription-service-env` | `transcription-service.env` (copy `transcription-service.env.example`) | `DATABASE_URL` and `RABBITMQ_URL` |
| `transcription-service-keys` | `secrets/keys.json` | The service keys, as in step 3 above |
| `transcription-service-engine` | `secrets/engine-token` | The token shared with the engine |

Create a key with the image of the service:

```bash
docker run --rm --entrypoint node ghcr.io/didactika/transcription-service:1.0.0 dist/main.keys.js \
  --id admin --scopes transcriptions:read,transcriptions:write,operations:read
```

In `kustomization.yaml` of the overlay set `PUBLIC_BASE_URL`, `MEDIA_ALLOWED_HOSTS` (in both config maps) and whatever else differs from the defaults.

### 2. Apply

```bash
kubectl apply -k etc/kubernetes/overlays/example
```

Run the migration job before the other pods of a new version start. Give the engine the cores and the memory it should use through the `resources` of its deployment: the engine measures the limits of its container and plans its slots from them.

### 3. Check

```bash
kubectl -n transcription-service get pods
kubectl -n transcription-service logs deploy/transcription-service-engine
```

The engine pod becomes ready when its model is loaded. Its start-up probe waits up to 15 minutes for the first download.

[Deployment and sizing](page:guides/deployment-and-sizing) explains how many processes of each kind to run and how to size the engine.

## Updating

1. Read the changelog of the new version.
2. Change the image tags: the three `TRANSCRIPTION_*_IMAGE` variables in Compose, or the `images` section of the Kustomize base or overlay.
3. Apply the database migrations first. In Compose the `migrate` container runs before the others on every `docker compose up -d`. In Kubernetes run the migration job before rolling out the deployments; the cluster removes a finished job one hour after it ends, so it can be applied again.
4. Start the new version. Work in progress is not lost: the jobs stay in the queue of PostgreSQL and are taken again. See [How it works](page:concepts/how-it-works#failures-and-restarts).

A new version of the engine that pins another revision of a model downloads that revision the first time it starts.
