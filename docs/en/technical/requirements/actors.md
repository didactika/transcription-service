---
id: ACT
status: draft
origin: code
sourceOfTruth: code
---

# Actors

| Actor | Type | Goal | Related use cases |
| --- | --- | --- | --- |
| Requester | Primary | Get the text of a medium over HTTP: ask, follow, read and cancel. An application or a person with a service key or a token, with the scopes `transcriptions:write` and `transcriptions:read` (`transcriptions:read_all` to see every request). | [UC-001](./use-cases/requestTranscription/README.md), [UC-004](./use-cases/followTranscription/README.md), [UC-005](./use-cases/readResult/README.md), [UC-006](./use-cases/cancelTranscription/README.md), [UC-007](./use-cases/listLanguages/README.md) |
| Ordering service | Primary | Get the text of a medium through the message bus: send `transcribe_media` or `cancel_transcription` and listen to the events. | [UC-002](./use-cases/orderTranscription/README.md), [UC-006](./use-cases/cancelTranscription/README.md) |
| Operator | Primary | Run the service: create keys, choose the models, watch the health, the queue and the engine. Holds `operations:read` and runs the images. | [UC-008](./use-cases/operateService/README.md), [UC-009](./use-cases/createKeys/README.md) |
| Media host | Secondary | Serves the medium at its address. Only the engine reads from it, and only the audio. | [UC-003](./use-cases/transcribeMedium/README.md) |
