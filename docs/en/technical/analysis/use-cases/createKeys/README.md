---
id: UC-009
name: createKeys
title: Create keys
status: draft
origin: code
sourceOfTruth: code
---

# UC-009 Create keys — analysis realization

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | [Requirements](../../../requirements/use-cases/createKeys/README.md) | **Analysis** | [Design](../../../design/use-cases/createKeys/README.md) | [Implementation](../../../implementation/use-cases/createKeys/README.md) | [Tests](../../../implementation/use-cases/createKeys/README.md#tests) |

Requirements: [README](../../../requirements/use-cases/createKeys/README.md)

## Participating classes

| Class | Stereotype | Responsibility |
| --- | --- | --- |
| Operator | actor | Runs the command and installs the entries. |
| CreateKeysCommand | boundary | Reads the arguments and prints. |
| CredentialController | control | Validates the arguments, creates secrets and key pairs. |
| Credential | entity | What is printed. |
| MessageKeys | control | Creates the signing and encryption pairs of the event keys. |

## Collaboration

![Collaboration](./collaboration.svg)

## Paths

| Path of the specification | Messages |
| --- | --- |
| Main flow | 1, 2, 3, 5 |
| A1: event keys | 1, 2, 4, 5 |
| A2: an entry is removed | no message: the service reloads the key file |
| E1, E2 | 2 refuses; the command exits with 1 |

## Notes

Only the hash of a service key is stored by the service. A lost key cannot be recovered: a new one is created and the old entry removed.
