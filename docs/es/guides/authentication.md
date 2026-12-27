---
title: Autenticación
summary: Cómo crear, rotar y revocar claves de servicio, cómo aceptar tokens de un proveedor de identidad y qué ámbito necesita cada operación.
order: 10
---

Todas las rutas de la API, salvo las de estado de salud, necesitan una credencial en la cabecera `Authorization: Bearer <credential>`. El servicio acepta dos tipos, y al menos uno debe estar configurado o la API no arranca:

| Tipo | Se configura con | Se usa para |
|---|---|---|
| Clave de servicio | `AUTH_KEYS_FILE` | Un sistema cliente que llama a la API por su cuenta: un backend, un script, una tarea programada |
| Token (JWT) | `AUTH_JWT_ISSUER` y las variables que la acompañan | Quienes llaman y ya obtienen tokens de un proveedor de identidad de su organización |

Ambos pueden estar activos al mismo tiempo.

## Ámbitos

Un *ámbito* es un permiso con nombre. Una credencial lleva una lista de ámbitos, y cada operación pide uno.

| Ámbito | Permite |
|---|---|
| `transcriptions:read` | Leer las transcripciones propias, sus resultados y los idiomas |
| `transcriptions:write` | Solicitar y cancelar transcripciones |
| `transcriptions:read_all` | Leer las transcripciones de todos los solicitantes, también las solicitadas mediante órdenes; no cancelarlas |
| `operations:read` | Leer la cola, las métricas y la capacidad del motor |

| Operación | Ámbito |
|---|---|
| `POST /v1/transcriptions` | `transcriptions:write` |
| `DELETE /v1/transcriptions/{uuid}` | `transcriptions:write` |
| `GET /v1/transcriptions` | `transcriptions:read` |
| `GET /v1/transcriptions/{uuid}` | `transcriptions:read` |
| `GET /v1/transcriptions/{uuid}/result` | `transcriptions:read` |
| `GET /v1/languages` | `transcriptions:read` |
| `GET /v1/operations/engine` | `operations:read` |
| `GET /v1/operations/queue` | `operations:read` |
| `GET /v1/operations/metrics` | `operations:read` |
| `GET /health/live`, `GET /health/ready` | Ninguno |

Dé a cada cliente solo los ámbitos que necesita. Un sistema que envía medios y lee sus propios resultados necesita `transcriptions:read` y `transcriptions:write`; un sistema de monitorización necesita solo `operations:read`.

## Claves de servicio

Una clave de servicio tiene la forma `svk_<id>.<secret>`. El `id` nombra al cliente y es visible; el secreto son 32 bytes aleatorios. El servicio nunca guarda la clave: el archivo de claves contiene solo una huella Argon2id del secreto, un valor a partir del cual el secreto no puede recuperarse.

### Crear una clave

La imagen del servicio contiene un comando que crea una clave. No escribe nada en ningún sitio; solo imprime.

```bash
docker compose run --rm --no-deps --entrypoint node api dist/main.keys.js \
  --id ingest --scopes transcriptions:read,transcriptions:write --expires 2027-12-31T00:00:00Z
```

Sin Compose, el mismo comando con la imagen:

```bash
docker run --rm --entrypoint node ghcr.io/didactika/transcription-service:1.0.0 dist/main.keys.js \
  --id ingest --scopes transcriptions:read,transcriptions:write --expires 2027-12-31T00:00:00Z
```

| Argumento | Obligatorio | Valor |
|---|---|---|
| `--id` | Sí | Nombre de la clave: letras, dígitos, `_` y `-`, como máximo 64 caracteres, empezando por una letra o un dígito |
| `--scopes` | Sí | Ámbitos separados por comas |
| `--expires` | No | Fecha, o fecha y hora con `Z` o un desfase, en ISO 8601, a partir de la cual la clave deja de funcionar |

La salida:

```text
Key (shown once, give it to whoever will use it):
svk_ingest.…

Entry for AUTH_KEYS_FILE:
{
  "id": "ingest",
  "hash": "$argon2id$…",
  "scopes": [
    "transcriptions:read",
    "transcriptions:write"
  ],
  "expires_at": "2027-12-31T00:00:00.000Z"
}
```

Entregue la clave a quien vaya a usarla, por un canal seguro. No puede mostrarse de nuevo.

### El archivo de claves

`AUTH_KEYS_FILE` nombra un archivo JSON con una lista, `keys`:

```json
{
  "keys": [
    {
      "id": "ingest",
      "hash": "$argon2id$…",
      "scopes": ["transcriptions:read", "transcriptions:write"],
      "expires_at": "2027-12-31T00:00:00.000Z"
    },
    {
      "id": "monitoring",
      "hash": "$argon2id$…",
      "scopes": ["operations:read"],
      "disabled": true
    }
  ]
}
```

| Campo | Obligatorio | Significado |
|---|---|---|
| `id` | Sí | El nombre que figura en la clave, entre `svk_` y el punto |
| `hash` | Sí | La huella Argon2id que imprime el comando |
| `scopes` | Sí | Lo que la clave puede hacer |
| `expires_at` | No | La clave se rechaza a partir de este momento |
| `disabled` | No | `true` rechaza la clave sin quitar su entrada |

En la instalación con Compose el archivo es `secrets/keys.json`. En Kubernetes es la clave `keys.json` del secreto `transcription-service-keys`.

### Añadir, rotar y revocar sin reiniciar

El servicio vuelve a leer el archivo cuando ha cambiado, y lo comprueba como máximo cada `AUTH_KEYS_RELOAD_SECONDS` (30 segundos por defecto). Ningún proceso necesita reiniciarse.

| Tarea | Pasos |
|---|---|
| Añadir una clave | Crearla y añadir su entrada a la lista |
| Rotar una clave | Crear una clave nueva con otro `id`, añadir su entrada, pasar el cliente a la clave nueva y después quitar la entrada antigua |
| Revocar una clave | Quitar su entrada, o definir `"disabled": true` |
| Limitar una clave en el tiempo | Crearla con `--expires` |

Un archivo que no puede leerse como JSON no detiene el servicio: las claves leídas antes siguen en uso y se escribe un error en el registro. Cuando el archivo se corrige, se lee de nuevo.

### Usar una clave

```bash
curl -H "authorization: Bearer svk_ingest.…" https://transcription.example.org/v1/transcriptions
```

## Tokens de un proveedor de identidad

Un *JWT* (JSON Web Token) es un texto firmado en el que un proveedor de identidad declara quién llama y qué puede hacer. El servicio acepta los tokens de un único emisor.

| Variable | Obligatorio | Significado |
|---|---|---|
| `AUTH_JWT_ISSUER` | Sí | El emisor; debe coincidir con el claim `iss` del token |
| `AUTH_JWT_AUDIENCE` | Sí | La audiencia; debe coincidir con el claim `aud` |
| `AUTH_JWT_JWKS_URL` | Una de las dos | Dirección en la que el emisor publica sus claves públicas (JWKS) |
| `AUTH_JWT_PUBLIC_KEY_FILE` | Una de las dos | Archivo con la clave pública, como JWKS o PEM |
| `AUTH_JWT_ALGORITHMS` | No | Algoritmos de firma aceptados. Por defecto, `RS256,PS256,ES256,EdDSA` |
| `AUTH_JWT_SCOPE_CLAIM` | No | Nombre del claim que lleva los ámbitos. Por defecto, `scope` |

Un *claim* es un campo del token. Un token se acepta cuando:

- su firma es válida para una de las claves públicas y uno de los algoritmos enumerados;
- `iss` y `aud` coinciden con la configuración;
- tiene un sujeto (`sub`) y una caducidad (`exp`), y no ha caducado; se tolera una diferencia de hasta 60 segundos entre relojes;
- el claim de ámbitos contiene el ámbito que necesita la operación, ya sea como un solo texto con los ámbitos separados por espacios o como una lista.

```json
{
  "iss": "https://id.example.org/",
  "aud": "transcription",
  "sub": "client-100001",
  "exp": 1797000000,
  "scope": "transcriptions:read transcriptions:write"
}
```

Los tokens sin firma y los firmados con un secreto compartido nunca se aceptan, diga lo que diga `AUTH_JWT_ALGORITHMS`.

## A quién pertenece una solicitud

La identidad de quien llama es el `id` de su clave o el `sub` de su token. Una solicitud pertenece a la identidad que la pidió.

| Quien llama | Ve |
|---|---|
| La identidad que la pidió | Sus propias solicitudes |
| Otra identidad | `404 not_found`, como si la solicitud no existiera |
| Una identidad con `transcriptions:read_all` | Todas las solicitudes, también las que llegaron como órdenes; solo cancela las suyas |

Un `request.uuid` que ya usó otra identidad responde `409 request_uuid_taken`.

## Cuando se rechaza el acceso

| Respuesta | Causa | Qué hacer |
|---|---|---|
| `401 unauthorized` | Sin credencial; una clave desconocida, caducada o deshabilitada; un token caducado, mal firmado o de otro emisor | Comprobar la cabecera y la credencial |
| `403 insufficient_scope` | La credencial es válida pero le falta el ámbito; `detail` lo nombra | Añadir el ámbito a la clave o al token |
| `429 rate_limited` | Más de `RATE_LIMIT_PER_MINUTE` peticiones en un minuto desde esta identidad (600 por defecto) | Reducir el ritmo de peticiones |

Todo rechazo se escribe en el registro de auditoría.
