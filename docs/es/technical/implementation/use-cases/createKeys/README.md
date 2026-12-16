---
id: UC-009
name: createKeys
title: Crear claves
status: draft
origin: code
sourceOfTruth: code
---

# UC-009 Crear claves — implementación

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | [Requisitos](../../../requirements/use-cases/createKeys/README.md) | [Análisis](../../../analysis/use-cases/createKeys/README.md) | [Diseño](../../../design/use-cases/createKeys/README.md) | **Implementación** | [Pruebas](../../../implementation/use-cases/createKeys/README.md#pruebas) |

Diseño: [README](../../../design/use-cases/createKeys/README.md)

## Código

| Elemento | Tipo | Ubicación | Verificado |
| --- | --- | --- | --- |
| `main` of the `keys` command | comando | `src/main.keys.ts:28` | sí |
| `ServiceKeyFormat` | seguridad | `src/modules/auth/service-key.format.ts:8` | sí |
| `ServiceKeyStore.identify` | seguridad | `src/modules/auth/service-key.store.ts:62` | sí |
| `ServiceKeyStore.reloadIfChanged` | seguridad | `src/modules/auth/service-key.store.ts:97` | sí |
| `MessageKeys` | seguridad | `src/modules/events/security/message-keys.ts:16` | sí |

## Pruebas

| Prueba | Cubre | Ubicación |
| --- | --- | --- |
| reads only well-formed keys | S1, flujo principal | `tests/unit/auth.spec.ts:25` |
| accepts a valid key with its scopes, and refuses a changed one | S1, flujo principal | `tests/unit/auth.spec.ts:31` |
| refuses an expired or disabled key | S2 | `tests/unit/auth.spec.ts:40` |
| stops accepting a key once it expires, also while it is remembered | S2 | `tests/unit/auth.spec.ts:46` |
| stops accepting a key removed from the file, without restarting | S3, A2, RN-015 | `tests/unit/auth.spec.ts:57` |
| refuses at start a check without its keys and a key file that is not a key | S4, A1 | `tests/unit/message-security.spec.ts:96` |
