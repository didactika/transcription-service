---
id: UC-009
name: createKeys
title: Crear claves
status: draft
origin: code
sourceOfTruth: code
---

# UC-009 Crear claves — realización de diseño

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | [Requisitos](../../../requirements/use-cases/createKeys/README.md) | [Análisis](../../../analysis/use-cases/createKeys/README.md) | **Diseño** | [Implementación](../../../implementation/use-cases/createKeys/README.md) | [Pruebas](../../../implementation/use-cases/createKeys/README.md#pruebas) |

Análisis: [README](../../../analysis/use-cases/createKeys/README.md)

## Elementos

| Elemento de diseño | Tipo | Destino en el código |
| --- | --- | --- |
| `main.keys` | comando | `src/main.keys.ts` |
| `SCOPES` | permisos | `src/modules/auth/scopes.ts` |
| `ServiceKeyFormat` | seguridad | `src/modules/auth/service-key.format.ts` |
| `ServiceKeyStore` | seguridad | `src/modules/auth/service-key.store.ts` |
| `EventCrypto.fingerprint` | seguridad | `src/modules/events/security/event-crypto.ts` |

## Secuencia

![Secuencia](./sequence.svg)

## Contratos

| Operación | Entrada | Salida | Errores |
| --- | --- | --- | --- |
| `keys --id --scopes [--expires]` | identificador, permisos, caducidad | clave y entrada para `AUTH_KEYS_FILE` (`id`, `hash`, `scopes`, `expires_at`) | identificador no válido, ningún permiso o uno desconocido, fecha no válida: mensaje en stderr, salida 1 |
| `keys --event-keys --namespace [--types]` | espacio de nombres, tipos de mensaje | claves privadas de firma y de cifrado; entradas para `EVENT_TRUSTED_KEYS_FILE` y `EVENT_RECIPIENT_KEYS_FILE` con sus huellas | espacio de nombres ausente o no válido, ningún tipo en `--types`: mensaje en stderr, salida 1 |

## Datos que toca

| Tabla o entidad | Operación |
| --- | --- |
| ninguna | el comando no toca ninguna base de datos ni escribe ningún fichero |
