---
title: Seguridad
summary: Cómo decide el servicio quién puede solicitar, qué direcciones de medios lee, qué conserva y qué olvida, y cómo se aíslan sus procesos de la red.
order: 50
---

El servicio lee archivos de direcciones que le dan otros sistemas y ejecuta sobre ellos trabajo pesado. Su seguridad descansa en cuatro ideas: todo el que llama está identificado, toda dirección se comprueba dos veces, se conserva lo mínimo posible y el motor es inaccesible desde fuera.

## Quién puede solicitar

Toda ruta de la API necesita una *credencial* en la cabecera `Authorization: Bearer`. Las únicas excepciones son las dos rutas de estado de salud. Hay dos tipos de credencial.

| Credencial | Qué es | Dónde se comprueba |
|---|---|---|
| Clave de servicio | Un secreto aleatorio creado para un sistema cliente, con la forma `svk_<id>.<secret>` | Contra el archivo `AUTH_KEYS_FILE`, que contiene solo una huella Argon2id de cada clave, nunca la clave |
| Token | Un JWT, una declaración firmada emitida por un proveedor de identidad en el que usted confía | Firma, emisor, audiencia y caducidad, con las claves públicas del emisor |

*Argon2id* es una función que convierte un secreto en una huella cuyo cálculo es lento a propósito, de modo que quien robe el archivo no pueda encontrar las claves probando muchas.

Ambos tipos dan a quien llama una *identidad* y una lista de *ámbitos*. Un ámbito es un permiso con nombre; cada operación pide uno.

| Ámbito | Permite |
|---|---|
| `transcriptions:read` | Leer las transcripciones propias, sus resultados y los idiomas |
| `transcriptions:write` | Solicitar y cancelar transcripciones |
| `transcriptions:read_all` | Leer las transcripciones de todos los solicitantes, también las solicitadas mediante órdenes |
| `operations:read` | Leer la cola, las métricas y la capacidad del motor |

| Situación | Respuesta |
|---|---|
| Sin credencial, o con una que no es válida | `401 unauthorized` |
| Una credencial válida sin el ámbito que necesita la operación | `403 insufficient_scope` |
| Más de `RATE_LIMIT_PER_MINUTE` peticiones en un minuto desde una misma identidad | `429 rate_limited` |

Todo rechazo se escribe en el registro de auditoría del servicio, igual que toda transcripción solicitada o cancelada a través de la API, con la identidad que lo hizo. El registro de auditoría no guarda contenido ni credenciales.

Los tokens se aceptan solo con firmas asimétricas (`RS256`, `PS256`, `ES256`, `EdDSA` por defecto). Un token sin firma, o firmado con un secreto compartido, nunca se acepta.

[Autenticación](page:guides/authentication) muestra cómo crear claves y configurar tokens.

## Quién ve qué

Una solicitud pertenece a la identidad que la pidió. Otra identidad que la pida recibe `404 not_found`, exactamente igual que si no existiera, de modo que nadie pueda averiguar qué identificadores están en uso.

Solo una identidad con `transcriptions:read_all` lee las solicitudes de todos los solicitantes, incluidas las que llegaron como órdenes desde el bus de mensajes.

## Qué direcciones se leen

Dejar que un servicio descargue cualquier dirección que se le dé es peligroso: quien llama podría hacerle leer sistemas internos. Por eso el servicio comprueba cada dirección de medio, dos veces.

**Cuando llega la solicitud**, el plano de control rechaza con `422 media_host_not_allowed` una dirección que:

- no es HTTPS;
- lleva un usuario o una contraseña;
- nombra una dirección privada o la máquina local;
- tiene un host que no está en `MEDIA_ALLOWED_HOSTS`, cuando esa lista no está vacía.

**Cuando se lee el audio**, el motor comprueba de nuevo, con lo que solo él puede saber:

- resuelve el nombre del host, y todas las direcciones que da el nombre deben ser públicas;
- sigue como máximo cinco redirecciones y comprueba cada dirección nueva del mismo modo;
- deja que ffmpeg use solo los protocolos de red y de archivo necesarios para leer un medio por HTTPS.

Asigne a `MEDIA_ALLOWED_HOSTS`, en el plano de control y en el motor, los hosts de los que realmente proceden sus medios. Con la lista vacía se lee cualquier host público.

> [!WARNING]
> `ALLOW_PRIVATE_NETWORKS=true` desactiva el rechazo de HTTP y de las direcciones privadas. Existe para pruebas y redes cerradas. No lo active en un servicio que recibe direcciones de sistemas que usted no controla por completo.

## Qué se conserva y qué se olvida

| Dato | Se conserva |
|---|---|
| La dirección del medio | Hasta que la solicitud está completada, fallida o cancelada. Entonces se borra y solo queda su host. La API nunca muestra la dirección |
| El audio | En la caché del motor mientras se trabaja en la solicitud. Se elimina cuando la solicitud termina y, en cualquier caso, tras `ENGINE_CACHE_TTL_SECONDS` sin uso |
| El vídeo | Nunca se descarga; el motor lee solo el audio |
| Las palabras de cada ventana | Hasta que se ensambla el resultado o se cancela la solicitud |
| El resultado | `RESULT_RETENTION_HOURS` desde que se completó, o hasta que se cancela la solicitud. Las palabras con sus tiempos forman parte de él solo cuando la solicitud pidió `word_timestamps` |
| La solicitud y su historial | `RETENTION_REQUEST_DAYS` desde que terminó |
| El registro de auditoría | `RETENTION_AUDIT_DAYS` |

Los eventos nombran una solicitud solo por su `uuid` y su `reference`. La dirección nunca viaja en un evento, y las palabras con sus tiempos tampoco.

`request.reference` es texto libre del solicitante que se devuelve en cada respuesta y en cada evento. No debe llevar secretos ni datos personales.

## Secretos

| Secreto | Cómo se entrega |
|---|---|
| Las claves de servicio | Solo sus huellas, en `AUTH_KEYS_FILE`. Una clave se muestra una vez, cuando se crea |
| El token compartido con el motor | `ENGINE_TOKEN_FILE` (un archivo, preferible) o `ENGINE_TOKEN`, de al menos 32 caracteres, el mismo en ambos lados |
| Las direcciones de la base de datos y del bus de mensajes | `DATABASE_URL` y `RABBITMQ_URL`, desde un secreto de la plataforma |

El motor compara el token en tiempo constante, lo que significa que el tiempo que tarda la comparación no da ninguna pista sobre el valor correcto.

## Red

Las piezas del servicio necesitan muy pocos caminos entre ellas.

| Pieza | Acepta conexiones de | Se conecta a |
|---|---|---|
| `api` | Los clientes, en su puerto (3000 por defecto) | Base de datos, motor |
| `worker` | Nadie | Base de datos, motor |
| `subscriber` | Nadie | Base de datos, bus de mensajes |
| `publisher` | Nadie | Base de datos, bus de mensajes |
| Motor | Solo `api` y `worker`, en el puerto 8090, con el token | Los hosts de los medios |

El motor no tiene puerto público. En el archivo de Compose no publica ninguno; en los manifiestos de Kubernetes, una política de red deja que solo los pods de la API y de los workers lleguen a él, y otra no deja que nada llegue al worker, al `subscriber` ni al `publisher`.

En los manifiestos de Kubernetes, la API acepta conexiones de los pods de su propio espacio de nombres y del espacio de nombres llamado `ingress`. Coloque delante un proxy inverso que termine TLS y active `TRUST_PROXY=true` para que el servicio lea la dirección del cliente de las cabeceras que añade el proxy.

## Endurecimiento de los contenedores

Todos los contenedores de los manifiestos proporcionados se ejecutan:

- como un usuario que no es root;
- con un sistema de archivos raíz de solo lectura;
- sin capacidades de Linux y sin derecho a obtener nuevos privilegios.

Los manifiestos de Kubernetes añaden el perfil seccomp predeterminado y una cuenta de servicio sin token.

## Qué responde la API

- Los errores son cuerpos `application/problem+json` con un `code` estable. Nunca llevan una traza de pila ni datos internos.
- Nunca se devuelve ningún identificador de la base de datos; todo identificador es un `uuid`.
- Un cuerpo con un campo que no está en el contrato se rechaza con `400 invalid_request`.
- Toda respuesta lleva `cache-control: no-store`, `x-content-type-options: nosniff`, `referrer-policy: no-referrer` y una política de seguridad de contenido que no permite nada.
- El acceso desde páginas web de otros orígenes (CORS) está desactivado salvo que `CORS_ORIGINS` enumere los orígenes permitidos.
