---
title: Trazabilidad
summary: Dónde vive en el código cada caso de uso, cada regla de negocio y cada comportamiento del motor, y qué pruebas lo cubren.
order: 10
---

# Trazabilidad

Este documento relaciona cada requisito con el código que lo lleva a cabo y con las pruebas que lo cubren. Los casos de uso y las reglas son los de [Casos de uso](../requirements/use-cases.md).

Las rutas se dan a partir de `src/` para el plano de control y de `tests/` para sus pruebas. El motor y sus pruebas están bajo `engine/`.

## Casos de uso

| Requisito | Código | Pruebas |
|---|---|---|
| UC-1 Solicitar una transcripción | `modules/requests` | `integration/transcriptions.spec.ts`, `unit/requests.spec.ts` |
| UC-2 Transcribir un medio | `modules/transcription`, `modules/planning`, `modules/assembly`, `engine/` | `integration/transcriptions.spec.ts`, `unit/domain.spec.ts`, `engine/tests` |
| UC-3 Seguir y leer | `modules/requests/requests.service.ts`, `request.views.ts`, `modules/assembly/subtitle-formats.ts` | `integration/transcriptions.spec.ts`, `contract/openapi.spec.ts` |
| UC-4 Cancelar | `modules/requests/request-ledger.ts` | `integration/transcriptions.spec.ts`, `integration/orders.spec.ts` |
| UC-5 Ordenar y escuchar en el bus | `modules/orders`, `modules/events`, `modules/assembly/transcript-parts.ts` | `integration/orders.spec.ts`, `integration/publisher.spec.ts`, `contract/asyncapi.spec.ts` |
| UC-6 Operar | `modules/operations`, `modules/requests/engine-info.controller.ts`, `modules/worker/runners/retention.runner.ts` | `integration/worker.spec.ts`, `contract/openapi.spec.ts` |

## Reglas de negocio

| Regla | Código | Pruebas |
|---|---|---|
| BR-1 Idempotencia por `request.uuid` | `modules/requests/requests.service.ts` | `integration/transcriptions.spec.ts`, `integration/orders.spec.ts` |
| BR-2 Direcciones de los medios | `modules/requests/media-address.ts`, `engine/speech_engine/media.py` | `unit/requests.spec.ts`, `unit/shared.spec.ts`, `engine/tests/test_media.py` |
| BR-3, BR-4 Idiomas | `modules/transcription/plan.runner.ts`, `modules/assembly/segment-builder.ts`, `engine/speech_engine/regions.py` | `integration/transcriptions.spec.ts`, `unit/domain.spec.ts`, `engine/tests/test_regions.py` |
| BR-5 Sin habla | `modules/transcription/plan.runner.ts`, `assembly.runner.ts` | `integration/transcriptions.spec.ts` |
| BR-6 Motor ocupado y motor que perdió el medio | `modules/transcription/engine-outcomes.ts`, `window.runner.ts`, `modules/queue/base.worker.ts` | `integration/transcriptions.spec.ts`, `unit/requests.spec.ts` |
| BR-7 Solo las solicitudes propias | `modules/requests/requests.service.ts` | `integration/transcriptions.spec.ts` |
| BR-8 Retención del resultado | `modules/transcription/assembly.runner.ts`, `modules/worker/runners/retention.runner.ts` | `integration/worker.spec.ts`, `integration/transcriptions.spec.ts` |
| BR-9 Órdenes en cualquier orden | `modules/requests/requests.service.ts` (`cancelOrder`) | `integration/orders.spec.ts` |
| BR-10 Eventos ligeros | `types/events/event.types.ts`, `modules/requests/request-ledger.ts` | `contract/asyncapi.spec.ts` |
| BR-11 Eventos con su cambio | `modules/events/event-outbox.ts` | `integration/publisher.spec.ts`, `integration/transcriptions.spec.ts` |
| BR-12 Trabajos fallidos | `modules/worker/service.worker.ts` | `integration/worker.spec.ts` |

## Otros comportamientos

| Comportamiento | Código | Pruebas |
|---|---|---|
| Configuración por proceso | `config` | `unit/shared.spec.ts`, `unit/environment-example.spec.ts` |
| Claves de servicio y tokens | `modules/auth` | `unit/auth.spec.ts` |
| Ventanas, segmentos y formatos | `modules/planning/window-planner.ts`, `modules/assembly` | `unit/domain.spec.ts` |
| Catálogo de modelos, modelo de idiomas y rutas (DEC-16, DEC-18, DEC-19) | `engine/speech_engine/library.py`, `catalogue.py` | `engine/tests/test_catalogue.py` |
| Adaptadores de los modelos y sus pesos | `engine/speech_engine/models` | `engine/tests/test_models.py` |
| Ranuras, hilos y tamaño de lote (DEC-5) | `engine/speech_engine/capacity.py`, `admission.py` | `engine/tests/test_capacity.py` |
| La API del motor | `engine/speech_engine/server.py` | `engine/tests/test_server.py` |

## Documentos relacionados

- [Casos de uso](../requirements/use-cases.md) enuncia cada caso y cada regla.
- [Decisiones](../design/decisions.md) enuncia las decisiones que se nombran en la última tabla.
- [Arquitectura](../design/architecture.md) describe los módulos y las partes del motor.
