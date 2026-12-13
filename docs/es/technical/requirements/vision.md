---
title: Visión
summary: El problema que resuelve el servicio, el producto en una frase, quién lo necesita y para qué, las cualidades que persigue y lo que deja fuera.
order: 10
---

# Visión

Este documento expone para qué sirve el servicio. Todo lo que dicen los demás documentos técnicos se deriva de él.

## El problema

Convertir horas de habla grabada en texto es lento y frágil cuando se hace como un único trabajo largo por medio:

- una caída hace perder el medio entero;
- la máquina está o bien ociosa o bien sin memoria;
- un medio con dos idiomas sale mal en uno de ellos;
- quien necesita el texto acaba preguntando una y otra vez si ya está listo, o descargando vídeos completos.

## El producto

**Voz a texto para cualquier audio o vídeo disponible en una dirección, tan rápido como permita la máquina, en todos los idiomas que cubren sus modelos y sin venirse abajo.**

## Quién lo necesita

| Parte interesada | Necesidad | Cómo responde el servicio |
|---|---|---|
| Aplicaciones | Pedir el texto y recibirlo sin preocuparse de cómo | Una solicitud por la API o mediante una orden; el resultado en el evento o por la API, en JSON, WebVTT, SubRip o texto |
| Operadores | Aprovechar la máquina por completo y no quedarse nunca sin memoria | Ventanas en paralelo; un motor que admite trabajo según la memoria y las ranuras, y avisa cuando está lleno |
| Contenido multilingüe | Cada parte en su idioma | Idiomas localizados región a región; los segmentos nunca mezclan dos |
| Integradores | Reaccionar a lo que ocurre | Órdenes y eventos en un bus de mensajes, con un contrato |
| Seguridad | Ninguna puerta abierta a la red ni a los datos | Lista de hosts permitidos para los medios, redes privadas rechazadas, motor sin puerto público, ámbitos, retención corta |

Algunos términos de la tabla, que se usan en todos estos documentos:

| Término | Significado |
|---|---|
| Medio | El archivo de audio o vídeo que se transcribe, en una dirección HTTPS |
| Región | Un intervalo de habla continua dentro de un medio |
| Ventana | Un tramo de unos diez minutos de un medio, cortado entre regiones, que se transcribe por separado |
| Segmento | Una línea del resultado: un inicio, un final, un texto y un idioma |
| Ranura | La capacidad del motor para transcribir una ventana |
| Orden | Un mensaje que otro servicio envía por el bus de mensajes para pedir algo |
| Evento | Un mensaje que el servicio publica en el bus de mensajes cuando ocurre algo |
| Ámbito | Un permiso que lleva una credencial |

## Cualidades

| Cualidad | Objetivo | Cómo se cumple o se mide |
|---|---|---|
| Velocidad | El modelo es el único cuello de botella | Sin el modelo, el plano de control por sí solo procesa unas 650 horas de audio por hora de reloj. Se midió con 40 transcripciones de un medio de 192 segundos pedidas a la vez, una API, un worker con `WORKER_CONCURRENCY=4` y un motor que ejecutaba el modelo sin pesos (`ENGINE_MODEL=fake`), en una estación de trabajo con 32 núcleos y 24 GiB de memoria para Docker |
| No venirse abajo | Ninguna caída por falta de memoria; una caída repite como mucho las ventanas que estaban en ejecución | El motor admite trabajo según un presupuesto de memoria. La recuperación se probó deteniendo a la fuerza el worker y el motor en mitad de 12 transcripciones: las 12 se completaron, con exactamente un resultado y un `transcription_completed` cada una, y sin ningún trabajo hecho dos veces |
| Cualquier idioma | Los del catálogo de modelos; uno que falta se rechaza con su código | `language_unsupported` para el medio, o `transcribed: false` para un idioma secundario |
| Varios idiomas | Cada región en su idioma | Probado con medios bilingües generados, de extremo a extremo con el motor real |
| El mismo texto | Las ventanas unidas dan el texto del conjunto | Las ventanas se cortan entre regiones de habla, así que ninguna palabra queda partida |

## Fuera del alcance

- **Saber de dónde procede un medio o para qué es su texto.** El servicio lee una dirección y devuelve una `reference` que no interpreta.
- **Traducir, subtitular o almacenar medios.** Lo hacen otros servicios, a partir de sus eventos.
- **Conservar los resultados.** Se eliminan `RESULT_RETENTION_HOURS` después de completarse.

## Documentos relacionados

- [Casos de uso](./use-cases.md) convierte estas necesidades en casos y reglas.
- [Arquitectura](../design/architecture.md) muestra cómo está construido el servicio para cumplir las cualidades.
