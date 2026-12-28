---
id: ACT
status: draft
origin: code
sourceOfTruth: code
---

# Actores

| Actor | Tipo | Objetivo | Casos de uso relacionados |
| --- | --- | --- | --- |
| Solicitante | Principal | Obtener el texto de un medio por HTTP: pedir, seguir, leer y cancelar, y leer los contratos del despliegue. Una aplicación o una persona con una clave de servicio o un token, con los permisos `transcriptions:write` y `transcriptions:read` (`transcriptions:read_all` para ver todas las solicitudes). | [UC-001](./use-cases/requestTranscription/README.md), [UC-004](./use-cases/followTranscription/README.md), [UC-005](./use-cases/readResult/README.md), [UC-006](./use-cases/cancelTranscription/README.md), [UC-007](./use-cases/listLanguages/README.md), [UC-010](./use-cases/readContracts/README.md) |
| Servicio que ordena | Principal | Obtener el texto de un medio por el bus de mensajes: enviar `transcribe_media`, dar la dirección del medio con `provide_media` cuando se le pide con `media_requested`, enviar `cancel_transcription` y escuchar los eventos. | [UC-002](./use-cases/orderTranscription/README.md), [UC-006](./use-cases/cancelTranscription/README.md) |
| Operador | Principal | Operar el servicio: crear claves, elegir los modelos, vigilar la salud, la cola y el motor, y atender las alertas. Tiene `operations:read` y ejecuta las imágenes. | [UC-008](./use-cases/operateService/README.md), [UC-009](./use-cases/createKeys/README.md) |
| Servidor del medio | Secundario | Sirve el medio en su dirección. Solo el motor lee de él, y solo el audio. | [UC-003](./use-cases/transcribeMedium/README.md) |

El motor de voz forma parte del sistema, no es un actor: es un proceso del servicio, accesible solo desde el plano de control con su token.
