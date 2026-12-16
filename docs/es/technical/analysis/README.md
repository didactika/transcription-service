---
id: ANA
status: draft
origin: code
sourceOfTruth: code
---

# Análisis

## Clases de análisis

![Clases de análisis](./class-diagram.svg)

Estereotipos: `<<boundary>>` interfaz, `<<control>>` coordinación, `<<entity>>` información del dominio.

| Clase | Estereotipo | Responsabilidad |
| --- | --- | --- |
| Transcriptions API, Languages API, Operations API, Contracts API | boundary | Las rutas HTTP con las que trabajan solicitantes y operadores. |
| Order consumer, Event relay | boundary | Toman las órdenes del bus y le envían los eventos. |
| Worker | boundary | Toma los trabajos de la cola y entrega cada uno a su ejecutor. |
| Speech engine | boundary | El proceso aparte que lee el audio y ejecuta los modelos. |
| keys command | boundary | Crea claves y las imprime. |
| Request intake | control | Valida una solicitud, aplica la idempotencia y la guarda con su planificación. |
| Request reader | control | Muestra una solicitud, una página de solicitudes o un resultado a quien puede verlos. |
| Request ledger | control | El único sitio que cambia el estado de una solicitud, con su historial y su evento. |
| Address check | control | Decide si una dirección se puede leer. |
| Message guard | control | Comprueba firmas y abre los campos sellados de las órdenes. |
| Media requests | control | Pide al servicio que ordena la dirección de un medio cuando llega su turno, la vuelve a pedir y hace fallar la solicitud cuando se agotan las peticiones. |
| Plan runner, Window runner, Assembly runner | control | Llevan una solicitud desde su planificación hasta su resultado. |
| Engine outcomes | control | Deciden si una llamada fallida al motor significa esperar, reintentar o fallar. |
| Loop finder | control | Dentro del motor, encuentra bucles de repetición en las palabras de un trozo, hace que el trozo se vuelva a decodificar y deja fuera lo que vuelve a repetirse. |
| Event outbox | control | Guarda cada evento en la transacción de su cambio. |
| Operations reader, Retention runner | control | Calculan las cifras del servicio y borran lo que superó su retención. |
| Request, Window, Transcript, Review stretch, Job, Message | entity | La información guardada. |

## Realizaciones de los casos de uso

| ID | Caso de uso | Colaboración |
| --- | --- | --- |
| UC-001 | [Pedir una transcripción](./use-cases/requestTranscription/README.md) | [colaboración](./use-cases/requestTranscription/collaboration.svg) |
| UC-002 | [Pedir una transcripción por el bus](./use-cases/orderTranscription/README.md) | [colaboración](./use-cases/orderTranscription/collaboration.svg) |
| UC-003 | [Transcribir un medio](./use-cases/transcribeMedium/README.md) | [colaboración](./use-cases/transcribeMedium/collaboration.svg) |
| UC-004 | [Seguir las transcripciones](./use-cases/followTranscription/README.md) | [colaboración](./use-cases/followTranscription/collaboration.svg) |
| UC-005 | [Leer un resultado](./use-cases/readResult/README.md) | [colaboración](./use-cases/readResult/collaboration.svg) |
| UC-006 | [Cancelar una transcripción](./use-cases/cancelTranscription/README.md) | [colaboración](./use-cases/cancelTranscription/collaboration.svg) |
| UC-007 | [Consultar los idiomas](./use-cases/listLanguages/README.md) | [colaboración](./use-cases/listLanguages/collaboration.svg) |
| UC-008 | [Operar el servicio](./use-cases/operateService/README.md) | [colaboración](./use-cases/operateService/collaboration.svg) |
| UC-009 | [Crear claves](./use-cases/createKeys/README.md) | [colaboración](./use-cases/createKeys/collaboration.svg) |
| UC-010 | [Leer los contratos](./use-cases/readContracts/README.md) | [colaboración](./use-cases/readContracts/collaboration.svg) |
