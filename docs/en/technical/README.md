---
title: Technical documentation
summary: Index of the design documentation of the service, what it is for, what it does, how it is built and why, organised by the disciplines of the Rational Unified Process.
order: 10
---

# Technical documentation

This part of the documentation is for whoever maintains or extends the service. It follows the disciplines of the Rational Unified Process, a way of organising the documentation of a system by what it must do (requirements), how it is built (design) and where each requirement lives in the code (implementation).

The other sections explain how to use and run the service. This one explains why it is the way it is.

## Requirements

| Document | What it answers |
|---|---|
| [Vision](./requirements/vision.md) | What problem the service solves, for whom, and what it deliberately does not do |
| [Use cases](./requirements/use-cases.md) | Who uses it and for what, with the rules that govern each case |

## Design

| Document | What it answers |
|---|---|
| [Architecture](./design/architecture.md) | The processes, the modules, the engine, the life of a request and what happens when a part fails |
| [Data](./design/data.md) | The schemas and tables, what each one keeps and for how long |
| [Decisions](./design/decisions.md) | The decisions taken, the alternatives and why |

## Implementation

| Document | What it answers |
|---|---|
| [Traceability](./implementation/traceability.md) | From each requirement to the code and the tests that cover it |

## Conventions

- The diagrams are written in PlantUML. Each one is a `.puml` file next to the page that shows it.
- Use cases are numbered `UC-1` to `UC-6`, the rules that govern them `BR-1` to `BR-12`, and the decisions `DEC-1` to `DEC-20`. The same identifiers are used in every document of this part.
- File names are given from `src/` for the control plane, from `engine/` for the speech engine and from `tests/` for the tests.
