---
id: REQ
status: draft
origin: code
sourceOfTruth: code
---

# Requisitos

## Índice

- [Actores](./actors.md)
- [Catálogo de requisitos](./requirements.md)

## Casos de uso

<!-- rup-flow:use-cases:start -->

| ID | Use case | Actor | Package | Requirement | Analysis | Design | Implementation | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| UC-001 | [Pedir una transcripción](./use-cases/requestTranscription/README.md) | Requester | Requests | RF-001 | [card](../analysis/use-cases/requestTranscription/README.md) | [card](../design/use-cases/requestTranscription/README.md) | [card](../implementation/use-cases/requestTranscription/README.md) | draft |
| UC-002 | [Pedir una transcripción por el bus](./use-cases/orderTranscription/README.md) | Ordering service | Messaging | RF-006, RF-007, RF-014 | [card](../analysis/use-cases/orderTranscription/README.md) | [card](../design/use-cases/orderTranscription/README.md) | [card](../implementation/use-cases/orderTranscription/README.md) | draft |
| UC-003 | [Transcribir un medio](./use-cases/transcribeMedium/README.md) | Requester, Ordering service | Transcription | RF-002, RF-003, RF-013, RF-014 | [card](../analysis/use-cases/transcribeMedium/README.md) | [card](../design/use-cases/transcribeMedium/README.md) | [card](../implementation/use-cases/transcribeMedium/README.md) | draft |
| UC-004 | [Seguir las transcripciones](./use-cases/followTranscription/README.md) | Requester | Requests | RF-004 | [card](../analysis/use-cases/followTranscription/README.md) | [card](../design/use-cases/followTranscription/README.md) | [card](../implementation/use-cases/followTranscription/README.md) | draft |
| UC-005 | [Leer un resultado](./use-cases/readResult/README.md) | Requester | Requests | RF-005, RF-013 | [card](../analysis/use-cases/readResult/README.md) | [card](../design/use-cases/readResult/README.md) | [card](../implementation/use-cases/readResult/README.md) | draft |
| UC-006 | [Cancelar una transcripción](./use-cases/cancelTranscription/README.md) | Requester, Ordering service | Requests | RF-008, RF-006 | [card](../analysis/use-cases/cancelTranscription/README.md) | [card](../design/use-cases/cancelTranscription/README.md) | [card](../implementation/use-cases/cancelTranscription/README.md) | draft |
| UC-007 | [Consultar los idiomas](./use-cases/listLanguages/README.md) | Requester | Catalogue | RF-009 | [card](../analysis/use-cases/listLanguages/README.md) | [card](../design/use-cases/listLanguages/README.md) | [card](../implementation/use-cases/listLanguages/README.md) | draft |
| UC-008 | [Operar el servicio](./use-cases/operateService/README.md) | Operator | Operations | RF-010, RF-011, RF-013 | [card](../analysis/use-cases/operateService/README.md) | [card](../design/use-cases/operateService/README.md) | [card](../implementation/use-cases/operateService/README.md) | draft |
| UC-009 | [Crear claves](./use-cases/createKeys/README.md) | Operator | Operations | RF-012 | [card](../analysis/use-cases/createKeys/README.md) | [card](../design/use-cases/createKeys/README.md) | [card](../implementation/use-cases/createKeys/README.md) | draft |
| UC-010 | [Leer los contratos](./use-cases/readContracts/README.md) | Requester | Catalogue | RF-015 | [card](../analysis/use-cases/readContracts/README.md) | [card](../design/use-cases/readContracts/README.md) | [card](../implementation/use-cases/readContracts/README.md) | draft |

### Use-case diagram

![Use cases](./use-case-overview.svg)

### By actor

#### Operator

![Operator](./use-cases-operator.svg)

#### Ordering service

![Ordering service](./use-cases-ordering_service.svg)

#### Requester

![Requester](./use-cases-requester.svg)

<!-- rup-flow:use-cases:end -->

El índice y sus diagramas se generan a partir de las fichas de los casos de uso con el comando `index`. Se editan las fichas (front matter: `actor`, `package`, `includes`, `extends`), no este bloque.

## Convenciones

- `specification.puml` es la fuente de verdad del comportamiento de un caso de uso: un diagrama de estados con la conversación Actor/Sistema.
- La interfaz del servicio es su API HTTP y el bus de mensajes, así que los casos de uso no tienen bocetos de pantalla.
- Cada carpeta de caso de uso contiene `README.md` y `specification.puml`.
