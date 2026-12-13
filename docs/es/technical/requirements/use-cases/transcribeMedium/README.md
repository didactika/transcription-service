---
id: UC-003
name: transcribeMedium
title: Transcribir un medio
actor: Requester, Ordering service
package: Transcription
status: draft
origin: code
sourceOfTruth: code
requirement: RF-002, RF-003
includes: 
extends: 
---

# UC-003 Transcribir un medio

| Resumen | Requisitos | Análisis | Diseño | Implementación | Pruebas |
| --- | --- | --- | --- | --- | --- |
| [Casos de uso](../../../requirements/use-case-overview.svg) | **Requisitos** | [Análisis](../../../analysis/use-cases/transcribeMedium/README.md) | [Diseño](../../../design/use-cases/transcribeMedium/README.md) | [Implementación](../../../implementation/use-cases/transcribeMedium/README.md) | [Pruebas](../../../implementation/use-cases/transcribeMedium/README.md#pruebas) |

## Información del caso de uso

| Campo | Valor |
| --- | --- |
| Actor | Requester, Ordering service |
| Paquete | Transcription |
| Objetivo | Convertir el habla de una solicitud guardada en segmentos, cada uno en su idioma. |
| Tipo | Secundario, esencial |
| Nivel | Subfunción |
| Requisito | RF-002, RF-003 |
| Entidades del dominio | Request, Medium, Region, Window, Segment, Transcript, Model, Job |

## Contexto

Una vez guardada la solicitud, el trabajo avanza solo en el `worker` y en el motor de voz. Se divide en trabajos para que un fallo repita una ventana y no el medio entero, y para que las ventanas de un medio se ejecuten en paralelo en cada hueco libre del motor.

## Precondiciones

- Una solicitud en `queued` con su trabajo `TRANSCRIPTION_PLAN`.
- El motor está listo, con su modelo principal y su modelo de idioma en memoria.

## Postcondiciones

- Éxito: La solicitud está `completed`, su resultado queda guardado con su huella y se publica `transcription_completed`; el motor libera su copia del audio.
- Fallo: La solicitud está `failed` con un `reason_code` y se publica `transcription_failed`.

## Flujo principal

| Paso | Actor | Sistema |
| --- | --- | --- |
| 1 |  | Toma el trabajo de planificación; el motor lee solo el audio del medio y encuentra las regiones con habla y el idioma de cada una. |
| 2 |  | Corta el habla en ventanas de unos `WINDOW_SECONDS`, siempre entre regiones, y encola un trabajo por ventana; publica `language_detected`. |
| 3 |  | Transcribe cada ventana en cualquier worker y en cualquier hueco libre, en cualquier orden; el motor agrupa las regiones por idioma y manda cada grupo a su modelo. |
| 4 |  | Cuando termina la última ventana, une las palabras en segmentos de como mucho `SEGMENT_MAX_CHARS` y `SEGMENT_MAX_SECONDS`, sin mezclar nunca dos idiomas. |
| 5 |  | Guarda el resultado, marca la solicitud como `completed`, encola la liberación del audio y publica `transcription_completed`, en una sola transacción. |

## Flujos alternativos

| ID | Empieza en el paso | Condición | Comportamiento | Termina |
| --- | --- | --- | --- | --- |
| A1 | 1 | El medio no se puede leer, o ninguno de sus idiomas tiene modelo. | Hace fallar la solicitud con su código (`language_unsupported` y otros). | Fin |
| A2 | 2 | El medio no tiene habla. | La completa sin segmentos. | Paso 5 |
| A3 | 3 | El motor está lleno, o perdió el medio tras reiniciarse. | Espera el tiempo que pide el motor sin gastar un intento, o vuelve a preparar el medio. | Paso 3 |
| A4 | 3 | Una llamada falla por algo que puede pasar. | Reintenta con una espera al azar que se duplica, hasta `WORKER_MAX_ATTEMPTS`; después hace fallar la solicitud. | Paso 3 o Fin |

## Reglas de negocio

| ID | Regla |
| --- | --- |
| RN-003 | Los idiomas se detectan región a región. Un único idioma esperado lo fija; varios acotan la elección. |
| RN-004 | Ningún segmento mezcla dos idiomas. Un idioma secundario sin modelo se deja fuera y se lista con `transcribed: false`; solo falla, con `language_unsupported`, un medio en el que ninguno de sus idiomas tiene modelo. |
| RN-005 | Un medio sin habla se completa sin segmentos. |
| RN-006 | Un motor lleno hace esperar al trabajo sin gastar un intento. Un motor que perdió el medio lo vuelve a leer. |
| RN-016 | Los modelos salen de la configuración: `ENGINE_MODEL` para el habla, `ENGINE_LANGUAGE_MODEL` para identificar idiomas y `ENGINE_LANGUAGE_ROUTES` para mandar algunos idiomas a otro modelo. |

## Especificación

Fuente de verdad del comportamiento: [specification.puml](./specification.puml)

![Especificación](./specification.svg)
