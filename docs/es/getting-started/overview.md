---
title: Visión general
summary: Qué es el servicio de transcripción, qué recibe y qué devuelve, las piezas que lo componen y los términos que usa esta documentación.
order: 10
---

El servicio de transcripción convierte en texto el habla de un archivo de audio o de vídeo. Se le indica la dirección HTTPS de un archivo, que esta documentación llama *medio*, y devuelve el texto dividido en bloques con sus tiempos, que pueden mostrarse como subtítulos.

Está diseñado para aprovechar toda la máquina sin quedarse sin memoria, para tratar un medio que contiene varios idiomas y para perder el menor trabajo posible cuando un proceso se detiene.

## Qué recibe y qué devuelve

| Se entrega | Se obtiene |
|---|---|
| La dirección HTTPS de un archivo de audio o de vídeo | Una transcripción con un estado que se puede seguir |
| Opcionalmente: un identificador propio, un texto libre propio, una prioridad, los idiomas esperados y la forma de los bloques de subtítulo | Los idiomas encontrados en el habla, con los segundos de habla en cada uno |
| | El texto en JSON, WebVTT, SubRip o texto plano, y el tiempo de cada palabra si se pidió |
| | Eventos en un bus de mensajes que informan de cada paso; el último lleva el texto completo |

El servicio lee solo el audio del medio. Nunca descarga un vídeo completo, nunca almacena el medio y elimina el resultado pasado un tiempo fijado (siete días por defecto).

Hay dos formas de solicitar una transcripción, con el mismo cuerpo:

- la API HTTP, `POST /v1/transcriptions`;
- una *orden*, un mensaje llamado `transcribe_media` que se publica en un bus de mensajes RabbitMQ.

## Qué ocurre con una solicitud

1. El servicio comprueba la dirección y guarda la solicitud.
2. El motor de voz lee el audio, localiza los intervalos en los que alguien habla e identifica el idioma de cada intervalo.
3. El habla se divide en tareas de unos diez minutos, siempre entre dos intervalos de habla, de modo que ninguna palabra queda partida.
4. Las tareas se transcriben en paralelo, cada intervalo con el modelo de su idioma.
5. Las palabras se unen en bloques de subtítulo que nunca mezclan dos idiomas, y el resultado se guarda y se publica.

[Cómo funciona](page:concepts/how-it-works) sigue una solicitud paso a paso.

## Las piezas

El servicio consta de un *plano de control* (la parte que recibe las solicitudes, mantiene su estado y reparte el trabajo), escrito en TypeScript con NestJS, y de un *motor de voz* (la parte que trata el audio y los modelos), escrito en Python. El plano de control es una sola imagen de contenedor que se ejecuta como cuatro procesos.

| Pieza | Qué hace |
|---|---|
| `api` | Responde a la API HTTP. No guarda estado propio, por lo que pueden ejecutarse varias copias en paralelo |
| `worker` | Toma trabajo de la cola: planificar, transcribir cada tarea, ensamblar el resultado, liberar el audio y eliminar los datos antiguos. Pueden ejecutarse varios a la vez |
| `subscriber` | Lee las órdenes del bus de mensajes. No es necesario cuando todo se solicita a través de la API |
| `publisher` | Envía los eventos al bus de mensajes. No es necesario cuando los eventos están desactivados |
| Motor de voz | Lee el audio con ffmpeg, localiza el habla, identifica los idiomas y transcribe, dentro de un presupuesto de memoria. No tiene puerto público |
| PostgreSQL | Guarda las solicitudes, los resultados, la cola de trabajo y los mensajes pendientes de envío |
| RabbitMQ | El bus de mensajes para las órdenes y los eventos. Opcional |
| Imagen de migración | Una segunda imagen del plano de control que aplica los cambios de la base de datos antes de que arranque una versión nueva |

## Glosario

| Término | Significado |
|---|---|
| Medio | El archivo de audio o de vídeo que se transcribe, identificado por su dirección HTTPS |
| Solicitud | Una transcripción pedida. Se identifica por `request.uuid` |
| Referencia | Un texto libre propio, de hasta 200 caracteres, que el servicio guarda y devuelve sin cambios en cada respuesta y en cada evento |
| Plano de control | Los cuatro procesos que reciben las solicitudes, mantienen su estado y reparten el trabajo; nunca tratan audio |
| Motor de voz, motor | El proceso de Python que lee el audio y ejecuta los modelos de voz |
| Modelo de voz, modelo | Una red neuronal que escribe el texto de un tramo de audio. Véase [Modelos](page:concepts/models) |
| Pesos | Los archivos de un modelo, que se descargan una vez y se cargan en memoria |
| Región | Un intervalo de habla continua localizado en el audio, de 28 segundos como máximo por defecto, con un solo idioma |
| Ventana | Una tarea: las regiones de unos diez minutos del medio, transcritas en una sola llamada al motor |
| Segmento | Un bloque de texto del resultado, con sus tiempos en milisegundos y en un solo idioma; una línea de subtítulo |
| Ranura | Una tarea que el motor ejecuta en un momento dado; el motor tiene un número fijo de ranuras |
| Hilo | Un núcleo que trabaja para una ranura; cada ranura tiene su propio grupo de hilos |
| Lote | Varias regiones entregadas a un modelo de una vez, lo que es más rápido que una a una |
| Trabajo | Una unidad de trabajo guardada en la cola, como «transcribir la ventana 3 de esta solicitud» |
| Cola | La tabla de PostgreSQL en la que esperan los trabajos; sobrevive a los reinicios |
| Reserva | La reserva que un worker mantiene sobre un trabajo mientras lo ejecuta; caduca si el worker muere |
| Orden | Un mensaje que pide al servicio que haga algo: `transcribe_media` o `cancel_transcription` |
| Evento | Un mensaje que el servicio publica para informar de que algo ocurrió, como `transcription_completed` |
| Bus de mensajes | El broker de mensajes RabbitMQ por el que viajan las órdenes y los eventos |
| Clave de enrutamiento | La etiqueta de un mensaje en el bus, que sirve para entregarlo a las colas que lo pidieron |
| Bandeja de salida | Una tabla en la que los eventos se escriben en la misma transacción de base de datos que el cambio del que informan, y desde la que el `publisher` los envía |
| Bandeja de entrada | Una tabla que recuerda las órdenes ya recibidas, de modo que una entrega repetida no hace nada dos veces |
| Idempotencia | Pedir dos veces da el mismo resultado que pedir una; aquí, un `request.uuid` repetido no crea trabajo nuevo |
| Clave de servicio | Una credencial aleatoria creada por el operador, que se envía en la cabecera `Authorization` |
| JWT | Un token firmado emitido por un proveedor de identidad, aceptado como credencial cuando hay un emisor configurado |
| Ámbito | Un permiso asociado a una credencial, como `transcriptions:write` |
| Huella | El hash SHA-256 de los segmentos, que sirve para comprobar que un resultado llegó completo |
| Retención | El tiempo que se conserva un tipo de registro antes de que el servicio lo elimine |
| Tasa de error de palabras (WER) | La proporción de palabras que un modelo escribe mal, la principal medida de calidad en los [estudios](page:studies/overview) |

## Siguientes pasos

- [Instalación](page:getting-started/installation) para ejecutar el servicio con Docker Compose o Kubernetes.
- [Primera solicitud](page:getting-started/first-request) para transcribir un medio partiendo de cero.
- [Elegir un modelo](page:guides/choose-a-model) para decidir qué modelo de voz se ajusta a sus idiomas y a su máquina.
- [Referencia de la API](page:reference/api) y [referencia de eventos](page:reference/events) para consultar cada endpoint y cada mensaje.
