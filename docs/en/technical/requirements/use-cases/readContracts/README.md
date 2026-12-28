---
id: UC-010
name: readContracts
title: Read the contracts
actor: Requester
package: Catalogue
status: draft
origin: code
sourceOfTruth: code
entryPoints: GET /v1/openapi.json, GET /v1/openapi.yaml, GET /v1/asyncapi.json, GET /v1/asyncapi.yaml
requirement: RF-015
includes: 
extends: 
---

# UC-010 Read the contracts

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | **Requirements** | [Analysis](../../../analysis/use-cases/readContracts/README.md) | [Design](../../../design/use-cases/readContracts/README.md) | [Implementation](../../../implementation/use-cases/readContracts/README.md) | [Tests](../../../implementation/use-cases/readContracts/README.md#tests) |

## Use-case information

| Field | Value |
| --- | --- |
| Actor | Requester |
| Secondary actors | None. |
| Package | Catalogue |
| Goal | Load the OpenAPI and AsyncAPI documents that the deployment runs. |
| Type | Primary, supporting |
| Level | User goal |
| Trigger | `GET /v1/openapi.json`, `/v1/openapi.yaml`, `/v1/asyncapi.json` or `/v1/asyncapi.yaml` |
| Requirement | RF-015 |
| Domain entities | Message |

## Context

A client, a gateway or a documentation portal loads the contracts from the deployment itself, so it is sure they are the ones it runs. The OpenAPI document names this deployment as its server.

## Stakeholders and interests

| Stakeholder | Interest |
| --- | --- |
| Requester | The contracts of the version it talks to, in JSON or YAML, with the address of the deployment. |
| Operator | Only callers that may read from the service see the contracts. |

## Preconditions

- The requester holds `transcriptions:read` and is within the rate limits.
- The image carries the documents in `CONTRACTS_DIR`.

## Postconditions

- Success: The requester has the document asked for, as kept in the repository; the OpenAPI document has `PUBLIC_BASE_URL` as its server.
- Failure: The answer says that the credential may not read or that the deployment does not carry the document.

## Main flow

| Step | Actor | System |
| --- | --- | --- |
| 1 | Sends `GET /v1/openapi.json`. | Identifies the credential and checks `transcriptions:read`. |
| 2 |  | Reads `openapi.yaml` from `CONTRACTS_DIR` and sets `servers` to `PUBLIC_BASE_URL`, "This deployment". |
| 3 | Receives `200` with the document as `application/json`. |  |

## Alternative flows

| ID | Starts at step | Condition | Behaviour | Ends |
| --- | --- | --- | --- | --- |
| A1 | 1 | Asks for `/v1/openapi.yaml`. | Answers the same document as YAML (`application/yaml`). | Step 3 |
| A2 | 1 | Asks for `/v1/asyncapi.json` or `/v1/asyncapi.yaml`. | Answers the AsyncAPI document as kept, in JSON or YAML. | Step 3 |

## Exception flows

| ID | Starts at step | Condition | Behaviour | Ends |
| --- | --- | --- | --- | --- |
| E1 | 1 | No valid credential, no `transcriptions:read`, or past the rate limit. | Answers `401`, `403` or `429`. | End |
| E2 | 2 | The deployment does not carry the document. | Answers `404 not_found`. | End |

## Business rules

None.

## Special requirements

| ID | How it constrains this use case |
| --- | --- |
| RNF-005 | The routes need `transcriptions:read`. |
| RNF-009 | The documents served are those the contract tests check the service against. |

## Extension points

None.

## Scenarios

| ID | Path | Expected outcome | Covered by |
| --- | --- | --- | --- |
| S1 | Main flow and A1 | The OpenAPI document kept, with this deployment as its server, in JSON and YAML | `tests/integration/contracts.spec.ts:25` |
| S2 | A2 | The AsyncAPI document kept, in JSON and YAML | `tests/integration/contracts.spec.ts:42` |
| S3 | E1 | `401` without a credential, `403` without the scope | `tests/integration/contracts.spec.ts:53` |
| S4 | E2 | `404` when the deployment does not carry the documents | `tests/integration/contracts.spec.ts:60` |

## Specification

Behaviour source of truth: [specification.puml](./specification.puml)

![Specification](./specification.svg)
