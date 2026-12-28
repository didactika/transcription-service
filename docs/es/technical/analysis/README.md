---
id: ANA
status: draft
origin: code
sourceOfTruth: code
---

# Análisis

## Clases de análisis

![Clases de análisis](./class-diagram.svg)

![Clases de análisis: órdenes y eventos](./class-diagram-messaging.svg)

![Clases de análisis: transcripción](./class-diagram-transcription.svg)

![Clases de análisis: operaciones](./class-diagram-operations.svg)

Estereotipos: `<<boundary>>` interfaz, `<<control>>` coordinación, `<<entity>>` información del dominio.

| Clase | Estereotipo | Responsabilidad |
| --- | --- | --- |
| API de transcripciones, API de idiomas, API de operaciones, API de contratos | boundary | Las rutas HTTP con las que trabajan solicitantes y operadores. |
| Consumidor de órdenes, Emisor de eventos | boundary | Toman las órdenes del bus y le envían los eventos. |
| Worker | boundary | Toma los trabajos de la cola y entrega cada uno a su ejecutor. |
| Motor de voz | boundary | El proceso aparte que lee el audio y ejecuta los modelos. |
| CreateKeysCommand | boundary | Crea claves y las imprime. |
| RequestController | control | Valida una solicitud, aplica la idempotencia y la guarda con su planificación. |
| RequestController | control | Muestra una solicitud, una página de solicitudes o un resultado a quien puede verlos. |
| ModelController, CredentialController, ReadContractsController | control | Listan los idiomas, crean las claves y sirven los contratos. |
| Registro de solicitudes | control | El único sitio que cambia el estado de una solicitud, con su historial y su evento. |
| Comprobación de direcciones | control | Decide si una dirección se puede leer. |
| Guardián de mensajes | control | Comprueba firmas y abre los campos sellados de las órdenes. |
| Peticiones de medios | control | Pide al servicio que ordena la dirección de un medio cuando llega su turno, la vuelve a pedir y hace fallar la solicitud cuando se agotan las peticiones. |
| Ejecutor de planificación, Ejecutor de ventanas, TranscriptController | control | Llevan una solicitud desde su planificación hasta su resultado. |
| Resultados del motor | control | Deciden si una llamada fallida al motor significa esperar, reintentar o fallar. |
| Detector de bucles | control | Dentro del motor, encuentra bucles de repetición en las palabras de un trozo, hace que el trozo se vuelva a decodificar y deja fuera lo que vuelve a repetirse. |
| Bandeja de salida de eventos | control | Guarda cada evento en la transacción de su cambio. |
| JobController, Ejecutor de retención | control | Calculan las cifras del servicio y borran lo que superó su retención. |
| Request, Window, Transcript, ReviewStretch, Job, Message | entity | La información guardada. |

## Realizaciones de los casos de uso

| ID | Caso de uso | Colaboración |
| --- | --- | --- |
| UC-001 | [Pedir una transcripción](./use-cases/requestTranscription/README.md) | [colaboración](./use-cases/requestTranscription/collaboration.svg) |
| UC-002 | [Pedir una transcripción por el bus](./use-cases/orderTranscription/README.md) | [colaboración](./use-cases/orderTranscription/collaboration.svg), [el medio](./use-cases/orderTranscription/collaboration-media.svg), [los eventos](./use-cases/orderTranscription/collaboration-events.svg) |
| UC-003 | [Transcribir un medio](./use-cases/transcribeMedium/README.md) | [colaboración](./use-cases/transcribeMedium/collaboration.svg), [las ventanas](./use-cases/transcribeMedium/collaboration-windows.svg), [el ensamblado](./use-cases/transcribeMedium/collaboration-assembly.svg) |
| UC-004 | [Seguir las transcripciones](./use-cases/followTranscription/README.md) | [colaboración](./use-cases/followTranscription/collaboration.svg) |
| UC-005 | [Leer un resultado](./use-cases/readResult/README.md) | [colaboración](./use-cases/readResult/collaboration.svg) |
| UC-006 | [Cancelar una transcripción](./use-cases/cancelTranscription/README.md) | [colaboración](./use-cases/cancelTranscription/collaboration.svg) |
| UC-007 | [Consultar los idiomas](./use-cases/listLanguages/README.md) | [colaboración](./use-cases/listLanguages/collaboration.svg) |
| UC-008 | [Operar el servicio](./use-cases/operateService/README.md) | [colaboración](./use-cases/operateService/collaboration.svg), [en segundo plano](./use-cases/operateService/collaboration-background.svg) |
| UC-009 | [Crear claves](./use-cases/createKeys/README.md) | [colaboración](./use-cases/createKeys/collaboration.svg) |
| UC-010 | [Leer los contratos](./use-cases/readContracts/README.md) | [colaboración](./use-cases/readContracts/collaboration.svg) |
