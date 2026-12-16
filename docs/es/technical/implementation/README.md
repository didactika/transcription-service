---
id: IMP
status: draft
origin: code
sourceOfTruth: code
---

# Implementación

Esta carpeta une el modelo con el código. El [mapa del código](./code-map.md) enumera cada elemento del modelo y dónde vive; cada caso de uso tiene una ficha con su código y sus pruebas. Las rutas empiezan en la raíz del repositorio: `src/` para el plano de control, `engine/` para el motor de voz, `tests/` y `engine/tests/` para las pruebas.

| ID | Caso de uso | Ficha |
| --- | --- | --- |
| UC-001 | Pedir una transcripción | [implementación](./use-cases/requestTranscription/README.md) |
| UC-002 | Pedir una transcripción por el bus | [implementación](./use-cases/orderTranscription/README.md) |
| UC-003 | Transcribir un medio | [implementación](./use-cases/transcribeMedium/README.md) |
| UC-004 | Seguir las transcripciones | [implementación](./use-cases/followTranscription/README.md) |
| UC-005 | Leer un resultado | [implementación](./use-cases/readResult/README.md) |
| UC-006 | Cancelar una transcripción | [implementación](./use-cases/cancelTranscription/README.md) |
| UC-007 | Consultar los idiomas | [implementación](./use-cases/listLanguages/README.md) |
| UC-008 | Operar el servicio | [implementación](./use-cases/operateService/README.md) |
| UC-009 | Crear claves | [implementación](./use-cases/createKeys/README.md) |
| UC-010 | Leer los contratos | [implementación](./use-cases/readContracts/README.md) |
