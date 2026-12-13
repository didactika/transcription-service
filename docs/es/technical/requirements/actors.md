---
id: ACT
status: draft
origin: code
sourceOfTruth: code
---

# Actores

| Actor | Tipo | Objetivo | Casos de uso relacionados |
| --- | --- | --- | --- |
| Requester | Principal | Obtener el texto de un medio por HTTP: pedir, seguir, leer y cancelar. Una aplicación o una persona con una clave de servicio o un token, con los permisos `transcriptions:write` y `transcriptions:read` (`transcriptions:read_all` para ver todas las solicitudes). | [UC-001](./use-cases/requestTranscription/README.md), [UC-004](./use-cases/followTranscription/README.md), [UC-005](./use-cases/readResult/README.md), [UC-006](./use-cases/cancelTranscription/README.md), [UC-007](./use-cases/listLanguages/README.md) |
| Ordering service | Principal | Obtener el texto de un medio por el bus de mensajes: enviar `transcribe_media` o `cancel_transcription` y escuchar los eventos. | [UC-002](./use-cases/orderTranscription/README.md), [UC-006](./use-cases/cancelTranscription/README.md) |
| Operator | Principal | Operar el servicio: crear claves, elegir los modelos y vigilar la salud, la cola y el motor. Tiene `operations:read` y ejecuta las imágenes. | [UC-008](./use-cases/operateService/README.md), [UC-009](./use-cases/createKeys/README.md) |
| Media host | Secundario | Sirve el medio en su dirección. Solo el motor lee de él, y solo el audio. | [UC-003](./use-cases/transcribeMedium/README.md) |
