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

<!-- use-cases:start -->

10 casos de uso, 3 actores.

| ID | Caso de uso | Actor | Paquete | Requisito | Análisis | Diseño | Implementación | Estado |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| UC-001 | [Pedir una transcripción](./use-cases/requestTranscription/README.md) | [Solicitante](./context-requester.svg) | Solicitudes | RF-001 | [ficha](../analysis/use-cases/requestTranscription/README.md) | [ficha](../design/use-cases/requestTranscription/README.md) | [ficha](../implementation/use-cases/requestTranscription/README.md) | borrador |
| UC-002 | [Pedir una transcripción por el bus](./use-cases/orderTranscription/README.md) | [Servicio que ordena](./context-ordering-service.svg) | Mensajería | RF-006, RF-007, RF-014 | [ficha](../analysis/use-cases/orderTranscription/README.md) | [ficha](../design/use-cases/orderTranscription/README.md) | [ficha](../implementation/use-cases/orderTranscription/README.md) | borrador |
| UC-003 | [Transcribir un medio](./use-cases/transcribeMedium/README.md) | [Solicitante](./context-requester.svg), [Servicio que ordena](./context-ordering-service.svg) | Transcripción | RF-002, RF-003, RF-013, RF-014 | [ficha](../analysis/use-cases/transcribeMedium/README.md) | [ficha](../design/use-cases/transcribeMedium/README.md) | [ficha](../implementation/use-cases/transcribeMedium/README.md) | borrador |
| UC-004 | [Seguir las transcripciones](./use-cases/followTranscription/README.md) | [Solicitante](./context-requester.svg) | Solicitudes | RF-004 | [ficha](../analysis/use-cases/followTranscription/README.md) | [ficha](../design/use-cases/followTranscription/README.md) | [ficha](../implementation/use-cases/followTranscription/README.md) | borrador |
| UC-005 | [Leer un resultado](./use-cases/readResult/README.md) | [Solicitante](./context-requester.svg) | Solicitudes | RF-005, RF-013 | [ficha](../analysis/use-cases/readResult/README.md) | [ficha](../design/use-cases/readResult/README.md) | [ficha](../implementation/use-cases/readResult/README.md) | borrador |
| UC-006 | [Cancelar una transcripción](./use-cases/cancelTranscription/README.md) | [Solicitante](./context-requester.svg), [Servicio que ordena](./context-ordering-service.svg) | Solicitudes | RF-008, RF-006 | [ficha](../analysis/use-cases/cancelTranscription/README.md) | [ficha](../design/use-cases/cancelTranscription/README.md) | [ficha](../implementation/use-cases/cancelTranscription/README.md) | borrador |
| UC-007 | [Consultar los idiomas](./use-cases/listLanguages/README.md) | [Solicitante](./context-requester.svg) | Catálogo | RF-009 | [ficha](../analysis/use-cases/listLanguages/README.md) | [ficha](../design/use-cases/listLanguages/README.md) | [ficha](../implementation/use-cases/listLanguages/README.md) | borrador |
| UC-008 | [Operar el servicio](./use-cases/operateService/README.md) | [Operador](./context-operator.svg) | Operaciones | RF-010, RF-011, RF-013 | [ficha](../analysis/use-cases/operateService/README.md) | [ficha](../design/use-cases/operateService/README.md) | [ficha](../implementation/use-cases/operateService/README.md) | borrador |
| UC-009 | [Crear claves](./use-cases/createKeys/README.md) | [Operador](./context-operator.svg) | Operaciones | RF-012 | [ficha](../analysis/use-cases/createKeys/README.md) | [ficha](../design/use-cases/createKeys/README.md) | [ficha](../implementation/use-cases/createKeys/README.md) | borrador |
| UC-010 | [Leer los contratos](./use-cases/readContracts/README.md) | [Solicitante](./context-requester.svg) | Catálogo | RF-015 | [ficha](../analysis/use-cases/readContracts/README.md) | [ficha](../design/use-cases/readContracts/README.md) | [ficha](../implementation/use-cases/readContracts/README.md) | borrador |

### Diagrama de casos de uso

![Casos de uso](./use-case-overview.svg)

### Por actor

#### Operador

![Operador](./use-cases-operator.svg)

#### Servicio que ordena

![Servicio que ordena](./use-cases-orderingservice.svg)

#### Solicitante

![Solicitante](./use-cases-requester.svg)

<!-- use-cases:end -->

El índice y sus diagramas se generan a partir de las fichas de los casos de uso con el comando `index`. Se editan las fichas (front matter: `actor`, `package`, `includes`, `extends`), no este bloque.

## Convenciones

- `specification.puml` es la fuente de verdad del comportamiento de un caso de uso: un diagrama de estados con la conversación Actor/Sistema.
- La interfaz del servicio es su API HTTP y el bus de mensajes, así que los casos de uso no tienen bocetos de pantalla.
- Cada carpeta de caso de uso contiene `README.md` y `specification.puml`.
