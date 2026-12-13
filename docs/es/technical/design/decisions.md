---
title: Decisiones
summary: Las decisiones de diseño del servicio, cada una con las alternativas que se consideraron y el motivo de la elección.
order: 30
---

# Decisiones

Cada fila es una decisión: qué se eligió, qué más se consideró y por qué. Los identificadores se usan en los demás documentos técnicos.

DEC-1 a DEC-15 y DEC-21 se refieren al servicio en su conjunto. DEC-16 a DEC-20 se refieren a los modelos y se apoyan en el estudio que se presenta en la sección de estudios de esta documentación.

## El servicio

| Id | Decisión | Alternativas | Por qué |
|---|---|---|---|
| DEC-1 | Un plano de control en TypeScript y un motor separado en Python, que se comunican mediante `engine/v1` por HTTP con un token | Un único servicio en Python con su propia cola y su propia API | El plano de control sigue el estándar de todos los servicios (cola, bandeja de salida, contratos). El motor es solo cálculo, sustituible y escalable por sí mismo |
| DEC-2 | Plan, ventanas y ensamblado como trabajos separados | Un trabajo por medio | Una caída repite como mucho una ventana. Las ventanas se ejecutan en paralelo en cualquier worker |
| DEC-3 | Ventanas cortadas entre regiones de habla, decididas en el plan | Porciones de tiempo fijas | Ninguna palabra queda partida y las ventanas son independientes |
| DEC-4 | Idiomas localizados región a región; los segmentos nunca mezclan dos | Un idioma por medio | Los medios multilingües salen bien en todos sus idiomas |
| DEC-5 | El motor admite trabajo según un presupuesto y responde `429`; el trabajo espera sin gastar un intento | El motor pone el trabajo en cola internamente; el trabajo falla y se reintenta | Nunca se queda sin memoria, y un motor ocupado no es un error |
| DEC-6 | Solo se lee el audio, desde la dirección, a una caché que se libera al final | Descargar vídeos completos | Menos disco, menos red, menos tiempo |
| DEC-7 | El resultado viaja en `transcription_completed`, en partes ordenadas por encima de `EVENT_MAX_BYTES`, con la huella del conjunto | Eventos sin el resultado, que se lee por la API | Quien consume eventos nunca necesita la API |
| DEC-8 | Los mensajes son JSON sin comprimir, que se mide como JSON frente al límite | gzip en `content-encoding` | La biblioteca de mensajería y sus consumidores leen JSON. Las partes mantienen cada mensaje por debajo del límite sin comprimir |
| DEC-9 | La huella se calcula sobre un JSON canónico de los segmentos | Sobre el JSON tal como se guarda | PostgreSQL reordena las claves en `jsonb`. Una forma canónica da la misma huella a todos los lectores |
| DEC-10 | `RequestLedger` es el único lugar que cambia un estado, condicionado al estado observado, con el historial en la misma sentencia | Actualizaciones repartidas entre los ejecutores | Las cancelaciones y los trabajos tardíos nunca se sobrescriben entre sí |
| DEC-11 | El mismo cuerpo para la API y para la orden; `request.uuid` hace que ambas sean idempotentes | Formas distintas | Una sola forma de solicitar, sea cual sea el canal |
| DEC-12 | Una cancelación que llega antes que su solicitud deja una solicitud cancelada | Ignorarla | Las órdenes pueden llegar en cualquier orden |
| DEC-13 | Cada solicitante solo ve sus propias solicitudes; `transcriptions:read_all` las ve todas | Todos lo ven todo | No se filtran las solicitudes de otros, ni siquiera su existencia |
| DEC-14 | Contratos en `docs/api`, que las pruebas comprueban en ambos sentidos | Contratos generados a partir de decoradores | El contrato lleva ejemplos y explicaciones, y las pruebas lo mantienen fiel |
| DEC-15 | Sin prototipos de pantalla | Dibujarlos | El servicio no tiene interfaz de usuario. Su interfaz son sus contratos |
| DEC-21 | Los mensajes del bus pueden firmarse con Ed25519 y llevar campos sensibles sellados para su receptor (X25519, HKDF-SHA256, AES-256-GCM), cada parte opcional y desactivada por defecto, con las claves identificadas por su huella; un mensaje rechazado se confirma y se registra, nunca se reintenta | Solo TLS; un único secreto compartido (HMAC) para todos los servicios; cifrar los mensajes completos | TLS protege solo el trayecto, no el broker ni sus colas. Un secreto compartido permitiría a cualquier servicio firmar como cualquier otro, mientras que las claves públicas limitadas por tipo no lo permiten. Sellar solo los campos que dan acceso, como `media.url`, mantiene legibles el enrutamiento y los registros. Las huellas permiten rotar una clave incluyendo la nueva junto a la anterior. Reintentar un mensaje rechazado no lo haría fiable |

*Idempotente* significa que hacer lo mismo dos veces tiene el mismo efecto que hacerlo una vez.

## Los modelos

Las cifras de esta tabla proceden de un estudio, realizado en una estación de trabajo con un procesador Intel Core i9-14900KF y sin tarjeta gráfica, con cada modelo en un contenedor de 20 núcleos y 8 GB. La tasa de error de palabras es la proporción de palabras mal escritas frente a una transcripción humana, como media de cinco idiomas sobre grabaciones de cinco minutos de habla leída. La velocidad son las horas de audio transcritas por hora de reloj, con una transcripción en 8 hilos.

| Id | Decisión | Alternativas | Por qué |
|---|---|---|---|
| DEC-16 | El motor ejecuta modelos de un catálogo, mediante un adaptador por familia. `ENGINE_MODEL` elige uno y `MODELS_FILE` sustituye el catálogo | Un único modelo integrado en el motor | Los modelos difieren en idiomas, errores, velocidad y memoria. Un despliegue elige el que le conviene y añade otro sin cambiar el motor. Solo se descargan y cargan los modelos elegidos |
| DEC-17 | El modelo predeterminado es Cohere Transcribe 2.0 nano sobre PyTorch, con las regiones entregadas en lotes ordenados por duración | Whisper medium con un beam de 5 y un tramo cada vez; otros entornos de ejecución para el mismo modelo | En el estudio tuvo la tasa de error de palabras más baja, 3.38 % frente a 8.21 %, a 31.8 horas de audio por hora frente a 4.5, y no omitió ninguna frase. Ordenar los lotes elevó su velocidad de 22.3 a 31.8 con el mismo texto. Los otros entornos de ejecución fueron más lentos con varias transcripciones a la vez y pierden el idioma o los tiempos de palabra |
| DEC-18 | Cohere Transcribe identifica los idiomas por sí mismo. Junto a cualquier otro modelo principal, el motor carga Whisper tiny para esta tarea | Un modelo mayor para identificar idiomas; un modelo hecho solo para ello | En el estudio, Whisper tiny distinguió los cinco idiomas en todos los fragmentos de 10 segundos, igual que los modelos Whisper mayores, en 202 ms por fragmento de 30 segundos frente a 1507 ms de Whisper medium |
| DEC-19 | Algunos idiomas pueden enviarse a un segundo modelo (`ENGINE_LANGUAGE_ROUTES`) | Un único modelo para todos los idiomas | Un modelo principal rápido puede completarse con otro para los idiomas que no conoce |
| DEC-20 | El audio no se limpia antes de transcribirlo | Reducción de ruido, realce de la voz, separación de la voz y la música | En el estudio, ninguna de seis estrategias redujo los errores de forma constante, y la más lenta añadía 12.6 minutos por hora de audio |

## Documentos relacionados

- [Arquitectura](./architecture.md) muestra el resultado de estas decisiones.
- [Datos](./data.md) muestra las tablas a las que se refieren DEC-9 y DEC-10.
- [Visión](../requirements/vision.md) da las cualidades a las que sirven estas decisiones.
