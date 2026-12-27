---
id: UC-009
name: createKeys
title: Create keys
status: draft
origin: code
sourceOfTruth: code
---

# UC-009 Create keys — design realization

| Overview | Requirements | Analysis | Design | Implementation | Tests |
| --- | --- | --- | --- | --- | --- |
| [Use cases](../../../requirements/use-case-overview.svg) | [Requirements](../../../requirements/use-cases/createKeys/README.md) | [Analysis](../../../analysis/use-cases/createKeys/README.md) | **Design** | [Implementation](../../../implementation/use-cases/createKeys/README.md) | [Tests](../../../implementation/use-cases/createKeys/README.md#tests) |

Analysis: [README](../../../analysis/use-cases/createKeys/README.md)

## Elements

| Design element | Kind | Code target |
| --- | --- | --- |
| `main.keys` | command | `src/main.keys.ts` |
| `SCOPES` | scopes | `src/modules/auth/scopes.ts` |
| `ServiceKeyFormat` | security | `src/modules/auth/service-key.format.ts` |
| `ServiceKeyStore` | security | `src/modules/auth/service-key.store.ts` |
| `EventCrypto.fingerprint` | security | `src/modules/events/security/event-crypto.ts` |

## Sequence

![Sequence](./sequence.svg)

## Contracts

| Operation | Input | Output | Errors |
| --- | --- | --- | --- |
| `keys --id --scopes [--expires]` | id, scopes, expiry | key and entry for `AUTH_KEYS_FILE` (`id`, `hash`, `scopes`, `expires_at`) | invalid id, no or unknown scope, invalid date: message on stderr, exit 1 |
| `keys --event-keys --namespace [--types]` | namespace, message types | signing and encryption private keys; entries for `EVENT_TRUSTED_KEYS_FILE` and `EVENT_RECIPIENT_KEYS_FILE` with fingerprints | missing or invalid namespace, no type in `--types`: message on stderr, exit 1 |

## Data touched

| Table or entity | Operation |
| --- | --- |
| none | the command touches no database and writes no file |
