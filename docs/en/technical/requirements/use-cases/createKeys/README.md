---
id: UC-009
name: createKeys
title: Create keys
actor: Operator
package: Operations
status: draft
origin: code
sourceOfTruth: code
entryPoints: main.keys
requirement: RF-012
includes: 
extends: 
---

# UC-009 Create keys

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | **Requirements** | [Analysis](../../../analysis/use-cases/createKeys/README.md) | [Design](../../../design/use-cases/createKeys/README.md) | [Implementation](../../../implementation/use-cases/createKeys/README.md) | [Tests](../../../implementation/use-cases/createKeys/README.md#tests) |

## Use-case information

| Field | Value |
| --- | --- |
| Actor | Operator |
| Secondary actors | The client that receives the service key; the other services that add the event keys to their files. |
| Package | Operations |
| Goal | Give a client a service key, or give the service the keys that sign and open its messages. |
| Type | Primary, supporting |
| Level | User goal |
| Trigger | `node dist/main.keys.js` (the `keys` script of the image) |
| Requirement | RF-012 |
| Domain entities | Credential, Message |

## Context

The API accepts service keys from a file, and the messages can be signed and sealed. The `keys` command of the image creates both kinds of keys, prints them and exits; it never writes a key anywhere by itself, so the operator decides where each one goes.

## Stakeholders and interests

| Stakeholder | Interest |
| --- | --- |
| Operator | A key and its entry ready to paste, created without touching any running process or database. |
| Client | Receives its key once; only its Argon2id hash is kept by the service. |
| Other services | Receive the public keys and fingerprints they need to check the signatures of the service and seal fields for it. |

## Preconditions

- The operator can run the image of the service.

## Postconditions

- Success: The operator has the key and the entry to add to `AUTH_KEYS_FILE`, or the two private keys of the messages and the entries for the key files of the other services.
- Failure: The command prints what is wrong, creates nothing and exits with status 1.

## Main flow

| Step | Actor | System |
| --- | --- | --- |
| 1 | Runs `keys --id <id> --scopes <scopes> [--expires <date>]`. | Checks the id (letters, digits, `_` and `-`, up to 64), the scopes against the scopes of the service and the date. |
| 2 |  | Creates a random secret and its Argon2id hash. |
| 3 | Receives the key, to give to the client once, and the entry for `AUTH_KEYS_FILE` with the id, the hash, the scopes and the expiry. |  |
| 4 | Adds the entry to `AUTH_KEYS_FILE`. | The service takes the new key within `AUTH_KEYS_RELOAD_SECONDS`, without restarting. |

## Alternative flows

| ID | Starts at step | Condition | Behaviour | Ends |
| --- | --- | --- | --- | --- |
| A1 | 1 | Runs `keys --event-keys --namespace <namespace> [--types a,b]`. | Creates an Ed25519 signing pair and an X25519 encryption pair, and prints both private keys and, with their fingerprints, the entry for the `EVENT_TRUSTED_KEYS_FILE` (types `<namespace>.*` or those of `--types`) and the entry for the `EVENT_RECIPIENT_KEYS_FILE` of the other services. | End |
| A2 | 4 | The operator removes an entry from `AUTH_KEYS_FILE`. | The key stops being accepted within `AUTH_KEYS_RELOAD_SECONDS`, without restarting. | End |

## Exception flows

| ID | Starts at step | Condition | Behaviour | Ends |
| --- | --- | --- | --- | --- |
| E1 | 1 | The id is missing or not valid, there is no scope or an unknown one, or the date is not ISO 8601. | Prints the error; nothing is created; exit status 1. | End |
| E2 | A1 | The namespace is missing or not valid, or `--types` names no type. | Prints the error; nothing is created; exit status 1. | End |

## Business rules

| ID | Rule |
| --- | --- |
| RN-015 | A key removed from `AUTH_KEYS_FILE` stops being accepted without restarting, within `AUTH_KEYS_RELOAD_SECONDS`. |
| RN-013 | The keys created with `--event-keys` are those that sign the events and open the sealed fields of the orders. |

## Special requirements

| ID | How it constrains this use case |
| --- | --- |
| RNF-005 | Only the hash of a service key is kept; a lost key is replaced, never recovered. |
| RNF-006 | Signing and sealing are configured separately with the keys printed here. |

## Extension points

None.

## Scenarios

| ID | Path | Expected outcome | Covered by |
| --- | --- | --- | --- |
| S1 | Main flow | Only well-formed keys are read; a valid key accepted with its scopes, a changed one refused | `tests/unit/auth.spec.ts:25`, `tests/unit/auth.spec.ts:31` |
| S2 | Step 3, expiry | An expired or disabled key refused, also while remembered | `tests/unit/auth.spec.ts:40`, `tests/unit/auth.spec.ts:46` |
| S3 | A2 | A key removed from the file stops being accepted without restarting | `tests/unit/auth.spec.ts:57` |
| S4 | A1 | A check without its keys, or a key file that is not a key, refused at start | `tests/unit/message-security.spec.ts:96` |
| S5 | E1 and E2 | The errors of the command | `tests/unit/keys-command.spec.ts:201` |

## Specification

Behaviour source of truth: [specification.puml](./specification.puml)

![Specification](./specification.svg)
