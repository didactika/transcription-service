---
id: REQ
status: draft
origin: code
sourceOfTruth: code
---

# Requirements

## Index

- [Actors](./actors.md)
- [Requirements catalogue](./requirements.md)

## Use cases

<!-- use-cases:start -->

10 use cases, 3 actors.

| ID | Use case | Actor | Package | Requirement | Analysis | Design | Implementation | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| UC-001 | [Ask for a transcription](./use-cases/requestTranscription/README.md) | [Requester](./context-requester.svg) | Requests | RF-001 | [card](../analysis/use-cases/requestTranscription/README.md) | [card](../design/use-cases/requestTranscription/README.md) | [card](../implementation/use-cases/requestTranscription/README.md) | draft |
| UC-002 | [Order a transcription on the bus](./use-cases/orderTranscription/README.md) | [Ordering service](./context-ordering-service.svg) | Messaging | RF-006, RF-007, RF-014 | [card](../analysis/use-cases/orderTranscription/README.md) | [card](../design/use-cases/orderTranscription/README.md) | [card](../implementation/use-cases/orderTranscription/README.md) | draft |
| UC-003 | [Transcribe a medium](./use-cases/transcribeMedium/README.md) | [Requester](./context-requester.svg), [Ordering service](./context-ordering-service.svg) | Transcription | RF-002, RF-003, RF-013, RF-014 | [card](../analysis/use-cases/transcribeMedium/README.md) | [card](../design/use-cases/transcribeMedium/README.md) | [card](../implementation/use-cases/transcribeMedium/README.md) | draft |
| UC-004 | [Follow transcriptions](./use-cases/followTranscription/README.md) | [Requester](./context-requester.svg) | Requests | RF-004 | [card](../analysis/use-cases/followTranscription/README.md) | [card](../design/use-cases/followTranscription/README.md) | [card](../implementation/use-cases/followTranscription/README.md) | draft |
| UC-005 | [Read a result](./use-cases/readResult/README.md) | [Requester](./context-requester.svg) | Requests | RF-005, RF-013 | [card](../analysis/use-cases/readResult/README.md) | [card](../design/use-cases/readResult/README.md) | [card](../implementation/use-cases/readResult/README.md) | draft |
| UC-006 | [Cancel a transcription](./use-cases/cancelTranscription/README.md) | [Requester](./context-requester.svg), [Ordering service](./context-ordering-service.svg) | Requests | RF-008, RF-006 | [card](../analysis/use-cases/cancelTranscription/README.md) | [card](../design/use-cases/cancelTranscription/README.md) | [card](../implementation/use-cases/cancelTranscription/README.md) | draft |
| UC-007 | [List the languages](./use-cases/listLanguages/README.md) | [Requester](./context-requester.svg) | Catalogue | RF-009 | [card](../analysis/use-cases/listLanguages/README.md) | [card](../design/use-cases/listLanguages/README.md) | [card](../implementation/use-cases/listLanguages/README.md) | draft |
| UC-008 | [Operate the service](./use-cases/operateService/README.md) | [Operator](./context-operator.svg) | Operations | RF-010, RF-011, RF-013 | [card](../analysis/use-cases/operateService/README.md) | [card](../design/use-cases/operateService/README.md) | [card](../implementation/use-cases/operateService/README.md) | draft |
| UC-009 | [Create keys](./use-cases/createKeys/README.md) | [Operator](./context-operator.svg) | Operations | RF-012 | [card](../analysis/use-cases/createKeys/README.md) | [card](../design/use-cases/createKeys/README.md) | [card](../implementation/use-cases/createKeys/README.md) | draft |
| UC-010 | [Read the contracts](./use-cases/readContracts/README.md) | [Requester](./context-requester.svg) | Catalogue | RF-015 | [card](../analysis/use-cases/readContracts/README.md) | [card](../design/use-cases/readContracts/README.md) | [card](../implementation/use-cases/readContracts/README.md) | draft |

### Use-case diagram

![Use cases](./use-case-overview.svg)

### By actor

#### Operator

![Operator](./use-cases-operator.svg)

#### Ordering service

![Ordering service](./use-cases-orderingservice.svg)

#### Requester

![Requester](./use-cases-requester.svg)

<!-- use-cases:end -->

The index and its diagrams are generated from the use-case cards by the `index` command. Edit the cards (front matter: `actor`, `package`, `includes`, `extends`), not this block.

## Conventions

- `specification.puml` is the behavioural source of truth of a use case: a statechart with the Actor/System conversation.
- The interface of the service is its HTTP API and the message bus, so the use cases have no wireframes.
- Each use-case folder holds `README.md` and `specification.puml`.
