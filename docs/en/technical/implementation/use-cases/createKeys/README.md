---
id: UC-009
name: createKeys
title: Create keys
status: draft
origin: code
sourceOfTruth: code
---

# UC-009 Create keys — implementation

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | [Requirements](../../../requirements/use-cases/createKeys/README.md) | [Analysis](../../../analysis/use-cases/createKeys/README.md) | [Design](../../../design/use-cases/createKeys/README.md) | **Implementation** | [Tests](../../../implementation/use-cases/createKeys/README.md#tests) |

Design: [README](../../../design/use-cases/createKeys/README.md)

## Code

| Element | Kind | Location | Verified |
| --- | --- | --- | --- |
| `main` of the `keys` command | command | `src/main.keys.ts:31` | yes |
| `ServiceKeyFormat` | security | `src/modules/auth/service-key.format.ts:8` | yes |
| `ServiceKeyStore.identify` | security | `src/modules/auth/service-key.store.ts:62` | yes |
| `ServiceKeyStore.reloadIfChanged` | security | `src/modules/auth/service-key.store.ts:97` | yes |
| `MessageKeys` | security | `src/modules/events/security/message-keys.ts:16` | yes |

## Tests

| Test | Covers | Location |
| --- | --- | --- |
| reads only well-formed keys | S1, main flow | `tests/unit/auth.spec.ts:25` |
| accepts a valid key with its scopes, and refuses a changed one | S1, main flow | `tests/unit/auth.spec.ts:31` |
| refuses an expired or disabled key | S2 | `tests/unit/auth.spec.ts:40` |
| stops accepting a key once it expires, also while it is remembered | S2 | `tests/unit/auth.spec.ts:46` |
| stops accepting a key removed from the file, without restarting | S3, A2, RN-015 | `tests/unit/auth.spec.ts:57` |
| refuses at start a check without its keys and a key file that is not a key | S4, A1 | `tests/unit/message-security.spec.ts:96` |
| prints a key that the printed entry identifies with its id and scopes, and no changed secret | main flow | `tests/unit/keys-command.spec.ts:82` |
| prints keys and entries with which a signed and sealed message passes | A1 | `tests/unit/keys-command.spec.ts:154` |
| exits with 1 and prints no key for %s | S5, E1, E2 | `tests/unit/keys-command.spec.ts:201` |
