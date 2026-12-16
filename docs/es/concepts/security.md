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
| `transcriptions:read_all` | Leer las transcripciones de todos los solicitantes, también las solicitadas mediante órdenes; no cancelarlas |
| `operations:read` | Leer la cola, las métricas y la capacidad del motor |

| Situación | Respuesta |
|---|---|
| Sin credencial, o con una que no es válida | `401 unauthorized` |
| Una credencial válida sin el ámbito que necesita la operación | `403 insufficient_scope` |
| Más de `RATE_LIMIT_PER_MINUTE` peticiones en un minuto desde una misma identidad | `429 rate_limited` |
| Más de `RATE_LIMIT_PER_MINUTE` autenticaciones fallidas en un minuto desde una misma dirección | `429 rate_limited` para toda petición de esa dirección hasta que termine el minuto, antes de comprobar ninguna credencial |

Todo rechazo se escribe en el registro de auditoría del servicio, igual que toda transcripción solicitada o cancelada a través de la API, con la identidad que lo hizo. El registro de auditoría no guarda contenido ni credenciales.

Los tokens se aceptan solo con firmas asimétricas (`RS256`, `PS256`, `ES256`, `EdDSA` por defecto). Un token sin firma, o firmado con un secreto compartido, nunca se acepta.

[Autenticación](page:guides/authentication) muestra cómo crear claves y configurar tokens.

## Quién ve qué

Una solicitud pertenece a la identidad que la pidió. Otra identidad que la pida recibe `404 not_found`, exactamente igual que si no existiera, de modo que nadie pueda averiguar qué identificadores están en uso.

Solo una identidad con `transcriptions:read_all` lee las solicitudes de todos los solicitantes, incluidas las que llegaron como órdenes desde el bus de mensajes. Las lee, nada más: cancelar una solicitud de otro solicitante responde `404 not_found`, y pedir con su `request.uuid` responde `409 request_uuid_taken`.

Cada identidad tiene su propio cupo de `RATE_LIMIT_PER_MINUTE` peticiones por minuto, también cuando varias llaman desde una misma dirección. Cada réplica de la API lleva su propio límite.

## Qué direcciones se leen

Dejar que un servicio descargue cualquier dirección que se le dé es peligroso: quien llama podría hacerle leer sistemas internos. Por eso el servicio comprueba cada dirección de medio, dos veces.

**Cuando llega la solicitud**, el plano de control rechaza con `422 media_host_not_allowed` una dirección que:

- no es HTTPS;
- lleva un usuario o una contraseña;
- nombra una dirección privada o la máquina local;
- tiene un host que no está en `MEDIA_ALLOWED_HOSTS`, cuando esa lista no está vacía.

**Cuando se lee el audio**, el motor comprueba de nuevo, con lo que solo él puede saber:

- resuelve el nombre del host, y todas las direcciones que da el nombre deben ser públicas;
- sigue como máximo cinco redirecciones, y cada dirección nueva debe ser HTTPS, sin credenciales y pública. A ellas no se les exige `MEDIA_ALLOWED_HOSTS`: la lista dice quién puede entregar un medio, y un host permitido, como un proveedor de medios, puede redirigir a donde guarda el contenido;
- dice de dónde viene en cada petición de un medio, con un `Referer` que lleva solo el origen de la dirección que recibió (`https://media.example.org/`), nunca su ruta ni su consulta. Un almacén que rechaza las peticiones que no vienen de ningún sitio, como hace una CDN que bloquea el acceso directo, sirve entonces aquello a lo que llevó esa dirección;
- deja que ffmpeg use solo los protocolos de red y de archivo necesarios para leer un medio por HTTPS.

Asigne a `MEDIA_ALLOWED_HOSTS`, en el plano de control y en el motor, los hosts que entregan sus medios: el host de las direcciones de las solicitudes, no el almacén que hay detrás. Con la lista vacía se lee cualquier host público.

> [!WARNING]
> `ALLOW_PRIVATE_NETWORKS=true` desactiva el rechazo de HTTP y de las direcciones privadas. Existe para pruebas y redes cerradas. No lo active en un servicio que recibe direcciones de sistemas que usted no controla por completo.

## Qué se conserva y qué se olvida

| Dato | Se conserva |
|---|---|
| La dirección del medio | Hasta que la solicitud está completada, rechazada, fallida o cancelada. Entonces se borra y solo queda su host. La API nunca muestra la dirección |
| El audio | En la caché del motor mientras se trabaja en la solicitud. Se elimina cuando la solicitud termina y, en cualquier caso, tras `ENGINE_CACHE_TTL_SECONDS` sin uso |
| El vídeo | Nunca se descarga; el motor lee solo el audio |
| Las palabras de cada ventana | Hasta que se ensambla el resultado, o la solicitud se rechaza, falla o se cancela |
| El resultado | `RESULT_RETENTION_HOURS` desde que se completó; una cancelación no lo acorta. Las palabras con sus tiempos forman parte de él solo cuando la solicitud pidió `word_timestamps` |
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
| Las claves privadas de los mensajes | `EVENT_SIGNING_KEY_FILE` y `EVENT_ENCRYPTION_KEY_FILE`, archivos procedentes de un secreto de la plataforma. Las claves públicas de `EVENT_TRUSTED_KEYS_FILE` y `EVENT_RECIPIENT_KEYS_FILE` no son secretas |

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

## Seguridad de los mensajes

Las órdenes y los eventos viajan por el bus de mensajes. Quien pueda publicar en el exchange podría enviar una orden en nombre de otro sistema, y quien pueda leer el tráfico o una cola podría leer lo que lleva un mensaje. Cuatro capas se ocupan de ello. Todas son opcionales y están desactivadas por defecto, y cada una se activa por sí sola, de modo que pueden adoptarse sistema a sistema.

| Capa | Protege frente a | Cómo se activa |
|---|---|---|
| TLS hacia el broker | Alguien en la red que lea o cambie los mensajes entre un proceso y el broker de mensajes | `RABBITMQ_URL=amqps://…`, y `NODE_EXTRA_CA_CERTS` cuando el certificado del broker procede de una autoridad de certificación privada |
| Firmas | Un mensaje falsificado o modificado por alguien que puede publicar en el exchange o llegar al broker; un sistema que envía un tipo de mensaje que no le corresponde | `EVENT_SIGNING_KEY_FILE` en el emisor; `EVENT_SIGNATURE_CHECK` y `EVENT_TRUSTED_KEYS_FILE` en el receptor |
| Campos sellados | Que cualquiera distinto del receptor lea un campo sensible: otros consumidores, los administradores del broker, sus registros y sus copias guardadas | `EVENT_RECIPIENT_KEYS_FILE` en el emisor; `EVENT_ENCRYPTION_KEY_FILE` en el receptor |
| Campos rechazados en claro | Un emisor que olvidó sellar un campo que el receptor espera sellado | `EVENT_ENCRYPTION_CHECK=require` en el receptor |

TLS protege los mensajes solo durante el trayecto. Las firmas y los campos sellados permanecen con el mensaje, también dentro del broker y de sus colas.

### Firmas

Una *firma* demuestra quién escribió un mensaje y que nadie lo ha cambiado. El servicio usa *Ed25519*: el emisor guarda una clave privada y entrega a cada receptor la clave pública correspondiente. La firma abarca el tipo del mensaje, que es su clave de enrutamiento, su identificador de mensaje y su cuerpo completo, escrito como JSON canónico (claves ordenadas, sin espacios). Cualquier cambio en el cuerpo la invalida, y un cuerpo firmado no puede reutilizarse con otro tipo.

Cuando `EVENT_SIGNING_KEY_FILE` está definida, el servicio firma cada mensaje que escribe en su bandeja de salida, y el `publisher` envía la firma junto con él en dos cabeceras: `x-signature-key`, la huella de la clave, y `x-signature`. Cada clave de `EVENT_TRUSTED_KEYS_FILE` indica en `types` los tipos de mensaje que puede firmar, de modo que un sistema con una clave válida tampoco puede firmar los mensajes de otro.

| `EVENT_SIGNATURE_CHECK` | Orden sin firmar | Orden firmada con una clave de confianza autorizada para su tipo | Clave desconocida, clave no autorizada para el tipo o firma que no se sostiene |
|---|---|---|---|
| `off` | Se acepta | Se acepta | Se acepta |
| `verify` | Se acepta | Se acepta | Se rechaza |
| `require` | Se rechaza | Se acepta | Se rechaza |

`verify` está pensado para el periodo en que los solicitantes empiezan a firmar; cambie a `require` cuando todos lo hagan.

### Campos sellados

Algunos campos solo debe poder leerlos su receptor. En este servicio se trata de `media.url` de la orden `transcribe_media`: una dirección que da acceso a un archivo durante un tiempo, de modo que quien la lea puede descargar el medio. Un solicitante que tenga la clave pública de este servicio la sella; solo este servicio guarda la clave privada que la abre.

Un campo sellado es un texto con la forma `sealed:v1:<fingerprint>:<data>`. El emisor acuerda una clave con el receptor mediante *X25519*, con un par de claves nuevo para cada valor, deriva de ella una clave de cifrado con *HKDF-SHA256* y cifra el valor con *AES-256-GCM*, que además detecta cualquier cambio. El tipo del mensaje y la ruta del campo quedan vinculados al resultado, de modo que un valor sellado no puede trasladarse a otro campo ni a otro mensaje. La huella identifica la clave que lo abre.

El `subscriber` abre todos los campos sellados antes de procesar la orden; a partir de ahí la dirección se trata como cualquier otra: se comprueba frente a `MEDIA_ALLOWED_HOSTS` y se borra cuando termina la solicitud. Con `EVENT_ENCRYPTION_CHECK=require`, se rechaza una orden cuyo `media.url` llega en claro. La API no se ve afectada: sus peticiones viajan por HTTPS y las protegen sus credenciales.

### Claves y rotación

Cada clave se identifica por su *huella*: los primeros 16 bytes del SHA-256 de su clave pública en bruto, escritos como 32 caracteres hexadecimales. Un receptor busca la clave de un mensaje por esa huella, así que varias claves pueden ser válidas a la vez y una clave se rota sin detener el tráfico. Los archivos solo se leen cuando arranca un proceso: después de cambiar uno, reinicie los procesos que lo leen.

| Clave | Cómo rotarla |
|---|---|
| La clave de firma de este servicio | Añada la nueva clave pública al `EVENT_TRUSTED_KEYS_FILE` de cada consumidor, junto a la anterior, y reinícielos. Después apunte `EVENT_SIGNING_KEY_FILE` a la nueva clave privada y reinicie `api`, `worker` y `subscriber`. Retire la clave pública anterior cuando la bandeja de salida ya no contenga ningún mensaje firmado con ella |
| La clave de cifrado de este servicio | Añada la nueva clave privada a `EVENT_ENCRYPTION_KEY_FILE`, junto a la anterior, y reinicie los procesos. Después sustituya la clave pública de `transcription` en el `EVENT_RECIPIENT_KEYS_FILE` de cada solicitante y reinícielos. Retire la clave privada anterior cuando no quede en las colas ninguna orden sellada con ella |
| La clave de un solicitante | El solicitante sigue la primera fila; este servicio incluye su nueva clave pública junto a la anterior en `EVENT_TRUSTED_KEYS_FILE` |

[Eventos y órdenes](page:guides/events-and-orders) muestra cómo crear las claves y dónde va cada parte.

### Un mensaje rechazado

Un mensaje que no supera alguna de estas comprobaciones se confirma, se escribe en el registro del `subscriber` como advertencia con su tipo, su identificador y el motivo, y nunca se reintenta: volver a intentarlo no lo haría fiable. No pasa a la cola `ORDER_DEAD_LETTER_QUEUE`, y el servicio no guarda ni publica nada por él, así que el solicitante de un `transcribe_media` rechazado no recibe ningún evento. [Resolución de problemas](page:guides/troubleshooting) enumera cada motivo y qué revisar.

### Usuarios en RabbitMQ

Dé a cada servicio su propio usuario en el broker de mensajes, nunca uno compartido, con permisos limitados a lo que usa:

| Permiso | Qué necesita el servicio |
|---|---|
| Configurar (configure) | El exchange `EVENT_EXCHANGE` y sus propias colas, `ORDER_QUEUE`, `ORDER_RETRY_QUEUE` y `ORDER_DEAD_LETTER_QUEUE`: el `publisher` y el `subscriber` los declaran al arrancar |
| Escribir (write) | El exchange, para publicar sus eventos, y sus propias colas, para mover una orden a `ORDER_RETRY_QUEUE` o `ORDER_DEAD_LETTER_QUEUE` |
| Leer (read) | Sus propias colas, y el exchange, para vincularle la cola de órdenes |
| Permisos de topic sobre el exchange | Publicar solo claves de enrutamiento de su espacio de nombres, `transcription.*`, y vincularse solo a ellas |

Por ejemplo, con los nombres predeterminados:

```bash
rabbitmqctl add_user transcription '<password>'
rabbitmqctl set_permissions -p <vhost> transcription '^(events|transcription\.orders.*)$' '^(events|transcription\.orders.*)$' '^(events|transcription\.orders.*)$'
rabbitmqctl set_topic_permissions -p <vhost> transcription events '^transcription\.' '^transcription\.'
```

Un solicitante necesita, a su vez, permiso para publicar las claves de enrutamiento de las órdenes que envía, como `transcription.transcribe_media`. Los permisos del broker limitan quién puede publicar; las firmas demuestran quién lo hizo, incluso cuando un usuario tiene más derechos de los que debería.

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
