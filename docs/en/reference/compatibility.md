---
title: Compatibility
summary: The versions of Node.js, Python, PostgreSQL, RabbitMQ and of the API and message contracts the service works with, and how to upgrade.
order: 60
---

This page describes the `main` branch of the repository. The latest release, `1.0.0`, and its published images do not have the changes listed as unreleased in `CHANGELOG.md`.

## Runtime and infrastructure

| Component | Version | Notes |
|---|---|---|
| Node.js | 20.19 or later | The images of the control plane use `node:24-alpine`, and the continuous integration runs on Node.js 24 |
| Python | 3.12 | The image of the speech engine uses `python:3.12-slim` |
| PostgreSQL | 17 | The version of the Compose file and of the tests |
| RabbitMQ | 4 | The version of the Compose file and of the tests. Only needed for orders and events |

## Contracts

| Contract | Version | File |
|---|---|---|
| HTTP API, under `/v1` | OpenAPI 3.1.0, contract version 1.0.0 | [OpenAPI document](asset:api/openapi.yaml) |
| Messages | AsyncAPI 3.0.0, contract version 1.0.0 | [AsyncAPI document](asset:api/asyncapi.yaml) |

The contract version does not change with the unreleased breaking changes: read `CHANGELOG.md` before upgrading a client.

## Other services

The service needs no other service of the organisation. It reads each medium from the HTTPS address the requester or the ordering service gives, and its speech engine is part of this repository.

## Upgrade from 1.0.0

1. Read the `Unreleased` section of `CHANGELOG.md`.
2. Adapt the clients of the API and the consumers of the events. Among the changes: `GET /v1/transcriptions` answers a HAL page (`data`, `pagination`, `_links`) instead of `{ items, next_cursor }`, the status `planning` is renamed `preparing`, and there are the new statuses `prepared` and `rejected`.
3. Update the configuration and the dashboards:

   | Before | Now |
   |---|---|
   | `RETENTION_OUTBOUND_CALL_DAYS` | `RETENTION_ENGINE_CALL_DAYS` |
   | `RETENTION_DELETED_RECORD_DAYS` | Removed |
   | Metric `outbound_calls` | `engine_calls` |

4. Stop the processes of the old version: the migrations rename a table and a status they write.
5. Run the migration image of the new version. `1.0.0` has one migration and `main` adds 13.
6. Start the new processes, the speech engine included.

One migration can stop, and says why:

| Migration | Stops when | What to do |
|---|---|---|
| `20261215100000_drop_deleted_record` | `operations.deleted_record` holds rows | Find out where they came from before running it again |

Expected result: the migration ends without errors, and `GET /health/ready` answers `200`.
