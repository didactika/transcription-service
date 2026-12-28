---
id: UC-002
name: orderTranscription
title: Pedir una transcripción por el bus
actor: OrderingService
package: Messaging
status: draft
origin: code
sourceOfTruth: code
entryPoints: "{namespace}.transcribe_media, {namespace}.provide_media, ORDER_INTAKE, main.subscriber, main.publisher"
requirement: RF-006, RF-007, RF-014
includes: transcribeMedium
extends: 
---

# UC-002 Pedir una transcripción por el bus

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | **Requisitos** | [Análisis](../../../analysis/use-cases/orderTranscription/README.md) | [Diseño](../../../design/use-cases/orderTranscription/README.md) | [Implementación](../../../implementation/use-cases/orderTranscription/README.md) | [Pruebas](../../../implementation/use-cases/orderTranscription/README.md#pruebas) |

## Información del caso de uso

| Campo | Valor |
| --- | --- |
| Actor | Servicio que ordena |
| Actores secundarios | Operator, que recibe `notification_generated` cuando una orden no se puede aplicar. |
| Paquete | Mensajería |
| Objetivo | Pedir una transcripción con un mensaje, dar la dirección del medio cuando se pide y recibir lo que ocurre como eventos. |
| Tipo | Principal, esencial |
| Nivel | Objetivo de usuario |
| Disparador | La orden `<EVENT_NAMESPACE>.transcribe_media` en `EVENT_EXCHANGE`, leída de `ORDER_QUEUE` |
| Requisito | RF-006, RF-007, RF-014 |
| Entidades del dominio | Solicitud, Medio, Mensaje, Transcripción, Tramo de revisión, Trabajo |

## Contexto

Otro servicio trabaja con el bus de mensajes, no por HTTP. Envía la orden `transcribe_media` y espera los eventos. Puede omitir la dirección del medio: el servicio la pide entonces con `media_requested` solo cuando llega el turno de la solicitud, para que un permiso de lectura de corta duración siga siendo válido cuando se lee el medio, y el servicio que ordena responde con `provide_media`. El resultado viaja en el evento `transcription_completed`, cortado en partes ordenadas cuando no cabe en un mensaje.

## Interesados e intereses

| Interesado | Interés |
| --- | --- |
| Servicio que ordena | Cada orden que envía se aplica una vez, y cada resultado, bueno o malo, le llega como evento; solo se le pide la dirección de un medio cuando se va a leer. |
| Operador | Una orden que no se puede leer se registra y nunca entra en bucle; una que no se puede aplicar lanza una alerta; un bus caído no pierde nada. |
| Otros servicios del bus | Los eventos nombran la solicitud solo por `uuid` y `reference`, y van firmados cuando hay una clave de firma. |

## Precondiciones

- El servicio ejecuta el `subscriber`, el `worker` y el `publisher`, con `EVENTS_ENABLED=true`.
- La orden lleva `uuid`, `fired_at` y `request.uuid`.
- Cuando el servicio comprueba firmas (`EVENT_SIGNATURE_CHECK=require`) o exige cifrado (`EVENT_ENCRYPTION_CHECK=require`), la orden va firmada por una clave de confianza y `media.url` llega sellado.

## Postcondiciones

- Éxito: La solicitud se guarda una sola vez y cada cambio suyo se anuncia con un evento guardado en la misma transacción que el cambio; el resultado llega al servicio que ordena en `transcription_completed`, con los tramos dejados fuera en `transcript.review`.
- Fallo: Una orden que no se puede leer se confirma y se registra, nunca se reintenta; una dirección que no se puede leer, o un medio que no se da a tiempo, rechaza la solicitud con `transcription_failed`; una orden que no puede aplicarse tras `WORKER_MAX_ATTEMPTS` hace fallar su solicitud con `retries_exhausted`.
- Garantía mínima: un evento se publica si y solo si su cambio se guardó, y una orden entregada dos veces no hace nada dos veces.

## Flujo principal

| Paso | Actor | Sistema |
| --- | --- | --- |
| 1 | Publica `transcribe_media` con `uuid`, `fired_at`, `request` (`uuid`, `reference`, `priority`), `media` (`url`, `content_type`, `duration_seconds`) y `options` (`languages`, `word_timestamps`, `segmentation`, `transcript_mode`, `region_max_seconds`). | El `subscriber` la toma de `ORDER_QUEUE`; la bandeja de entrada anota su identificador de mensaje. |
| 2 |  | Comprueba la firma y abre un `media.url` sellado, según digan `EVENT_SIGNATURE_CHECK` y `EVENT_ENCRYPTION_CHECK`. |
| 3 |  | Valida la orden con su esquema; los campos que no conoce se dejan fuera, en cualquier nivel, y se rellenan los valores por defecto. |
| 4 |  | Anota la orden como un trabajo `ORDER_INTAKE`, identificado por su `uuid`, junto con las órdenes que llegaron con ella en una sola sentencia, y la confirma una vez hecho el commit. |
| 5 |  | El `worker` toma un lote de hasta 200 órdenes anotadas y las aplica en una sola transacción: cancelaciones, después medios dados, después solicitudes nuevas, cada tipo dentro de un punto de guardado. |
| 6 |  | Comprueba la dirección de cada solicitud nueva y guarda las solicitudes en `queued`, con una sola inserción, y sus planes, una inserción por prioridad. |
| 7 |  | El trabajo sigue en [Transcribir un medio](../transcribeMedium/README.md); cada cambio de la solicitud guarda su evento en la bandeja de salida en la misma transacción. |
| 8 |  | El `publisher` envía los eventos guardados a `EVENT_EXCHANGE`, cada uno con su tipo como clave de enrutado, firmados cuando `EVENT_SIGNING_KEY_FILE` está definido. |
| 9 | Recibe `language_detected`, `transcription_started` y `transcription_completed` en una o varias partes ordenadas. |  |

## Flujos alternativos

| ID | Empieza en el paso | Condición | Comportamiento | Termina |
| --- | --- | --- | --- | --- |
| A1 | 1 | El broker vuelve a entregar la misma orden. | La bandeja de entrada conoce su identificador de mensaje; no se anota nada dos veces. | Fin |
| A2 | 6 | El `request.uuid` ya se conoce, o perteneció a una solicitud pasada su retención. | No crea nada; un `request.uuid` pasado su retención se registra. | Fin |
| A3 | 6 | La orden no tiene `media.url`. | Guarda la solicitud en `queued` sin dirección. Cuando le llega el turno, UC-003 la pasa a `awaiting_media` y publica `media_requested` con `attempt` 1. | A4 |
| A4 | A3 | El servicio que ordena publica `provide_media` con `request.uuid` y `media.url` (sellado cuando se exige). | Los pasos 1 a 5 se ejecutan para ella; la solicitud pasa a `preparing`, por delante de los planes de su prioridad que siguen esperando su turno, o, cuando sus ventanas esperaban una nueva dirección, sus ventanas se despiertan. | Paso 7 |
| A5 | A3 | `provide_media` no llega dentro de `MEDIA_REQUEST_TIMEOUT_MS`. | Vuelve a publicar `media_requested` con el siguiente `attempt`, hasta `MEDIA_REQUEST_ATTEMPTS`. | A4 |
| A6 | A4 | Se aplican juntos varios `provide_media` de una misma solicitud. | Solo cuenta el más reciente por `fired_at`. | Paso 7 |
| A7 | A4 | `provide_media` nombra una solicitud que no espera su medio. | No cambia nada. | Fin |
| A8 | 7 | La dirección dada deja de abrir el medio (`media_access_denied`). | UC-003 descarta la dirección y vuelve a publicar `media_requested`: una solicitud que se está preparando vuelve a `awaiting_media`; una con ventanas las conserva, y estas esperan. | A4 |
| A9 | 9 | El resultado es mayor que `EVENT_MAX_BYTES`. | `transcription_completed` viaja en partes ordenadas, cada una con `part.index`, `part.count` y la huella del total. | Fin |
| A10 | 9 | El motor dejó tramos fuera tras un bucle de repetición. | Cada parte los lista en `transcript.review`; la solicitud sigue siendo `completed`. | Fin |
| A11 | 7 | El servicio que ordena cancela la solicitud. | Se aplica [Cancelar una transcripción](../cancelTranscription/README.md); se publica `transcription_canceled`. | Fin |
| A12 | 8 | Ninguna cola está enlazada a la clave de enrutado de un evento. | El publisher lo cuenta como publicado y no lo vuelve a enviar. | Fin |

## Flujos de excepción

| ID | Empieza en el paso | Condición | Comportamiento | Termina |
| --- | --- | --- | --- | --- |
| E1 | 2 | Con la comprobación de firmas activa, la orden no está firmada, se alteró después de firmarse o la firmó una clave que no es de confianza para su tipo; si se exige cifrado, `media.url` llega en claro; un campo sellado no se puede abrir. | La confirma, registra el motivo y no cambia nada. | Fin |
| E2 | 3 | La orden no sigue su esquema, o contiene un carácter NUL o UTF-16 roto. | La confirma, registra el motivo y no cambia nada; la bandeja de entrada guarda una copia con esos caracteres sustituidos. | Fin |
| E3 | 4 | La orden no se puede anotar. | La librería la envía a `ORDER_RETRY_QUEUE` y, tras `ORDER_MAX_ATTEMPTS`, a `ORDER_DEAD_LETTER_QUEUE`. | Paso 1 o Fin |
| E4 | 6 | La dirección no se puede leer. | Guarda la solicitud como `rejected` con `media_host_not_allowed` y publica `transcription_failed` con `side: requester`. | Fin |
| E5 | 5 | Falla la aplicación de un tipo de orden. | Deshace solo sus propias escrituras y aplica sus órdenes una a una; la que falla se vuelve a intentar más tarde en su propio trabajo, contando el intento, mientras las demás se aplican. | Paso 5 |
| E6 | E5 | Una orden agota `WORKER_MAX_ATTEMPTS`. | Hace fallar su solicitud con `retries_exhausted` (o, para una solicitud que nunca se creó, publica solo `transcription_failed`) y lanza `notification_generated` (`transcription_job_failed`). | Fin |
| E7 | A5 | Se agotaron las `MEDIA_REQUEST_ATTEMPTS` peticiones. | Rechaza la solicitud con `media_unreachable` y publica `transcription_failed`. | Fin |
| E10 | 6 | El modelo del motor no escribe el `transcript_mode` de la orden. | La solicitud se crea; el motor la rechaza antes de leer el medio con `option_unsupported` y se publica `transcription_failed` sin `allowed` ([Transcribir un medio](../transcribeMedium/README.md), E7). Sin `transcript_mode`, la orden se comporta como antes. | Fin |
| E8 | A4 | La dirección dada no se puede leer. | Rechaza la solicitud que la esperaba con `media_host_not_allowed` y publica `transcription_failed`. | Fin |
| E9 | 7 | La transcripción se rechaza o falla. | Publica `transcription_failed` con `reason_code` y `side` (ver UC-003). | Fin |

## Reglas de negocio

| ID | Regla |
| --- | --- |
| RN-001 | Un `request.uuid` repetido no crea trabajo nuevo, tampoco mientras se conserva la lápida de su solicitud. |
| RN-010 | Cada evento nombra su solicitud por `uuid` y `reference` y nada más; un resultado demasiado grande para `EVENT_MAX_BYTES` viaja en partes ordenadas, cada una con la huella del total. |
| RN-011 | Un evento se publica si y solo si su cambio se guardó. |
| RN-013 | Con la comprobación de firmas activa, se rechaza una orden sin firma, alterada o ajena; si se exige cifrado, se rechaza `media.url` en claro. |
| RN-022 | Un tramo dejado fuera nunca hace fallar la solicitud; cada parte de `transcription_completed` lista los tramos en `review`. |
| RN-023 | El medio de una orden sin `media.url` se pide solo cuando llega su turno, se vuelve a pedir a tiempo, y la solicitud falla cuando se agotan las peticiones. |
| RN-024 | De varios `provide_media` de una misma solicitud aplicados juntos, cuenta el más reciente por `fired_at`. |

## Requisitos especiales

| ID | Cómo condiciona este caso de uso |
| --- | --- |
| RNF-002 | Una orden solo se confirma una vez anotada; el worker la aplica en una transacción, así que un fallo la repite sin hacerla dos veces. |
| RNF-006 | Las firmas y el `media.url` sellado solo se comprueban cuando se configura; los eventos solo se firman cuando hay una clave de firma. |
| RNF-007 | Los eventos nunca llevan la dirección del medio; se olvida al cerrarse la solicitud. |
| RNF-009 | Las órdenes y los eventos siguen `docs/api/asyncapi.yaml`, que además indica los límites que el servicio aplica a las órdenes. |

## Puntos de extensión

| Punto | Caso de uso |
| --- | --- |
| Después del paso 6 | Incluye [Transcribir un medio](../transcribeMedium/README.md) (UC-003). |
| Cualquier paso mientras se trabaja en la solicitud | [Cancelar una transcripción](../cancelTranscription/README.md) (UC-006) mediante `cancel_transcription`. |

## Escenarios

| ID | Camino | Resultado esperado | Cubierto por |
| --- | --- | --- | --- |
| S1 | Flujo principal | Una solicitud y un plan por muchas veces que llegue la orden | `tests/integration/orders.spec.ts:105` |
| S2 | Pasos 4 y 5 | Órdenes anotadas por lotes y aplicadas en una pasada, primero las cancelaciones | `tests/integration/transcriptions.spec.ts:251` |
| S3 | A3 y A4 | `media_requested` solo cuando llega el turno; se transcribe cuando llega `provide_media` | `tests/integration/transcriptions.spec.ts:271` |
| S4 | A5 y E7 | Se vuelve a pedir cuando no se da a tiempo; se rechaza tras la última petición | `tests/integration/transcriptions.spec.ts:357` |
| S5 | A6 | Cuenta la dirección más reciente por `fired_at`, sea cual sea el orden de llegada | `tests/integration/request-lifecycle.spec.ts:237` |
| S6 | A8 | Se pide una nueva dirección cuando la dada caducó antes de planificar; falla cuando se agotan las peticiones | `tests/integration/transcriptions.spec.ts:428` |
| S7 | E8 | Un lote de medios tomado con una lectura y dos escrituras; la solicitud con una dirección rechazada queda rechazada | `tests/integration/request-lifecycle.spec.ts:218` |
| S8 | E4 | Solicitud rechazada y `transcription_failed` para una dirección que no se puede leer | `tests/integration/orders.spec.ts:142` |
| S9 | E2 | Una orden fuera de su esquema se confirma y se ignora; una con campos desconocidos se acepta; una con un carácter NUL se aparta una vez | `tests/integration/orders.spec.ts:166`, `tests/integration/orders.spec.ts:155`, `tests/integration/orders.spec.ts:180` |
| S10 | E1 | Dirección sellada aceptada; órdenes sin firma, en claro o alteradas rechazadas | `tests/integration/order-security.spec.ts:109`, `tests/integration/order-security.spec.ts:121` |
| S11 | E5 | Las demás órdenes del lote se aplican; el intento se cuenta solo en la orden que falla | `tests/integration/request-lifecycle.spec.ts:177` |
| S12 | E6 | La solicitud de una orden sin intentos falla con `transcription_failed` | `tests/integration/request-lifecycle.spec.ts:199` |
| S13 | A2 | Un `request.uuid` pasado su retención no vuelve a transcribir nada | `tests/integration/request-lifecycle.spec.ts:154` |
| S14 | A9 | Un resultado grande cortado en partes ordenadas que se vuelven a unir en el total | `tests/integration/transcriptions.spec.ts:650` |
| S15 | A10 | `review` en cada parte de `transcription_completed` | `tests/integration/transcriptions.spec.ts:159` |
| S16 | Paso 8 y A12 | Eventos enviados una vez, firmados; un evento que nadie escucha se cuenta como publicado | `tests/integration/publisher.spec.ts:32`, `tests/integration/publisher.spec.ts:72` |
| S17 | Paso 9 | Cada evento que publica el servicio es como lo describe AsyncAPI | `tests/contract/asyncapi.spec.ts:73` |
| S18 | Paso 1 y E8 | `transcript_mode` y `region_max_seconds` admitidos y guardados; una orden sin ellos se guarda igual que antes; `clean`, o un tramo más largo del que admite el modelo, termina con `option_unsupported` | `tests/unit/requests.spec.ts:164`, `tests/integration/transcript-options.spec.ts:142`, `tests/integration/transcript-options.spec.ts:163` |

## Especificación

Fuente de verdad del comportamiento: [specification.puml](./specification.puml)

### La orden

![La orden](./specification.svg)

### El medio y el resultado

![El medio y el resultado](./specification-media.svg)
