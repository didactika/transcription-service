---
title: Eficiencia del motor
summary: "El motor de voz medido en un contenedor como el de producción, 20 núcleos y 6 GiB, con su propio plan: la memoria de cada parte, la velocidad de cada reparto de los núcleos, los hilos que giran en vacío, la memoria de los medios largos, los medios sin idioma, una cola larga y la configuración elegida a partir de ello."
order: 57
---

El estudio midió los modelos con su propio programa de pruebas, y [Comprobación dentro del motor](page:studies/engine-validation) midió cada modelo a través del motor, una transcripción cada vez. Esta página mide el motor tal como se ejecuta en producción: en un contenedor de 20 núcleos y 6 GiB, con varias ranuras, un carril de análisis y descargas a la vez, alimentado por un programa que se comporta como el `worker`. Responde cuánta memoria ocupa cada parte, qué reparto de los núcleos da más audio por hora dentro de esa memoria, si los hilos gastan núcleos mientras esperan y con qué cifras debe contar el plan del motor.

## Cómo se midió

| Elemento | Qué se usó |
|---|---|
| Máquina | El equipo del estudio: Intel Core i9-14900KF, sin tarjeta gráfica. Sus 20 primeros procesadores lógicos, dados al motor, son 8 núcleos de rendimiento con dos hilos cada uno y 4 núcleos de eficiencia; durante las mediciones se ejecutaba otro trabajo en los 12 restantes |
| Contenedor | `--cpus 20 --cpuset-cpus 0-19 --memory 6g --memory-swap 6g`: 20 núcleos y 6 GiB sin intercambio, como en producción. Sistema de archivos raíz de solo lectura y la caché de audio en un volumen de disco, como en la base de Kubernetes |
| Motor | La imagen de este repositorio, `cohere-transcribe-2.0-nano`, con los pesos en un volumen local |
| Audio | Grabaciones de dominio público de habla leída en español (LibriVox), cortadas o unidas en medios de 5, 20 y 60 minutos, 3 y 12 horas, en MP3; y un vídeo de 20 minutos, 720p H.264 con audio AAC |
| Cola | Ocho medios a la vez, 195 minutos en total: dos de 60 minutos, tres de 20 y tres de 5, cada uno con el idioma indicado (`es`) salvo que se diga otra cosa |
| Llamante | Un programa que hace lo que hace el `worker`: una solicitud entra mientras la reserva preparada (las ranuras) y la canalización (ranuras más reserva) tienen sitio, tantos planes a la vez como descargas, ventanas de 600 segundos repartidas con equidad entre las solicitudes |
| Muestras | Cada medio segundo: la memoria del contenedor (memoria anónima, la parte que no se puede devolver, y `memory.peak`, todas las páginas que se le cargan), el tiempo de procesador que usó y los hilos de sus procesos que se estaban ejecutando o listos para ejecutarse |

Lea las cifras con tres cautelas:

- **La velocidad varía entre ejecuciones.** El mismo reparto dio entre 30.8 y 39.1 horas de audio por hora en tres ejecuciones, según lo que se ejecutaba en los otros 12 procesadores en ese momento. Las comparaciones se hacen entre ejecuciones seguidas, y se repiten.
- **Aquí los hilos no son núcleos.** Dos ranuras de 8 hilos comparten 8 núcleos de rendimiento con dos hilos cada uno: una ranura sola trabajó a entre 20 y 24 veces el tiempo real, dos a la vez a unas 14 cada una.
- **La memoria anónima es la que importa.** El núcleo del sistema devuelve las páginas en caché de los pesos y del audio antes de quedarse sin memoria; la memoria anónima no puede devolverla. `memory.peak` cuenta ambas, así que acota la memoria anónima por arriba.

## Memoria de cada parte

| Parte | Medido | Cifra del plan |
|---|---|---|
| Modelo cargado, en espera | 2031 MiB: los pesos en 32 bits y el entorno de ejecución | `memory_mb` 2048 MB |
| Una transcripción, una llamada al modelo | Crece con el lote: 173 MiB más para una región de 28 segundos, 344 para dos, 861 para cuatro, 1552 para ocho, 3171 para dieciséis | — |
| Una transcripción, ranuras a la vez | De 990 a 1205 MiB por ranura con dos ranuras, hasta 1194 con tres, lotes de 8 | `slot_memory_mb` 1280 MB (antes 768) |
| Carril de análisis, solo la voz | 95 MiB para 5 minutos, 187 para una hora, 123 para tres horas, 258 para doce horas | — |
| Carril de análisis, con identificación de idiomas | 705 MiB para una hora de audio, de los que 501 son el modelo diciendo el idioma de 8 regiones a la vez | `analysis_memory_mb` 768 MB (antes, la memoria de una transcripción) |
| Descarga | ffmpeg: 12 MiB propios para audio, 16 MiB para el vídeo 720p; de 52 a 57 MiB contando las bibliotecas compartidas | 64 MB (antes 128 MB) |
| Memoria retenida tras el trabajo | De 2750 a 3100 MiB tras una cola, frente a 2031 antes: memoria liberada que el proceso conserva y vuelve a usar, no memoria que siga creciendo (véase la cola larga más abajo) | — |

### El audio de los medios largos

Antes de este cambio, el carril de análisis leía en memoria todo el audio de un medio, y el detector de voz lo copiaba varias veces más, para encontrar su voz. Los mismos medios a través del motor, antes y después:

| Medio | Antes | Después |
|---|---|---|
| 5 minutos | 120 MiB | 95 MiB |
| 1 hora | 849 MiB | 187 MiB |
| 3 horas | 2242 MiB | 123 MiB |
| 12 horas, el más largo que acepta el motor | El motor agotó sus 6 GiB y se detuvo (`memory.peak` 6144 MiB) | 258 MiB, 87 segundos |

El detector de voz lee ahora la caché en trozos de cinco minutos. Sus probabilidades son idénticas bit a bit; una prueba las compara con la forma anterior en cada frontera de trozo.

## Repartos de los núcleos

Cada fila es la cola de 195 minutos con las ranuras, los hilos y el lote fijados a mano. Las descargas y el carril de análisis toman los núcleos que dejan las ranuras: 3 × 6 deja una descarga y un hilo de análisis, 3 × 5 tres descargas y dos hilos. Cuatro ranuras de cinco hilos no están en la tabla: con ellas no queda ningún núcleo para el carril de análisis y las descargas, y el motor las recorta a 4 × 4.

| Reparto | Lote | Horas de audio por hora, cada ejecución | Núcleos ocupados | Hilos listos para ejecutarse | Memoria anónima, máxima | `memory.peak` | Espera media de una solicitud |
|---|---|---|---|---|---|---|---|
| 2 × 8 | 8 | 30.3, 29.2, 30.9 | 15.2 | 15.4 | 4442 MiB | 5057 MiB | de 309 a 328 s |
| 2 × 8 | 4 | 31.7 | 15.5 | 15.6 | 3484 MiB | 3875 MiB | 311 s |
| 3 × 6 | 4 | 31.7 | 16.9 | 17.1 | 3605 MiB | 4081 MiB | 303 s |
| 3 × 5 | 4 | 33.9 | 14.3 | 14.5 | 3816 MiB | 4303 MiB | 261 s |
| 4 × 4 | 4 | 32.2 | 14.1 | 14.5 | 4094 MiB | 4660 MiB | 276 s |
| 3 × 6 | 8 | 39.1, 30.8, 35.1 | 16.8 | 17.2 | **5612 MiB** | **6074 MiB** | de 244 a 320 s |

- **Tres ranuras con lotes de 8 no caben en 6 GiB.** Fueron las más rápidas de media, pero una ejecución llegó a 5612 MiB de memoria anónima y a 6074 MiB de los 6144 MiB del contenedor: un poco más, como una región larga en cada ranura a la vez o un carril de análisis identificando idiomas, y el motor se detiene.
- **Los repartos que caben con holgura no son más rápidos que 2 × 8 con lotes de 8.** Los lotes de 4 reducen a la mitad la memoria de una ranura, pero con ellos tres o cuatro ranuras dieron de 31.7 a 33.9 horas por hora, dentro de la variación entre ejecuciones de 2 × 8 (de 29.2 a 30.9).
- **Ninguna ranura esperó mientras había trabajo.** En todas las ejecuciones las ranuras estuvieron ocupadas desde la primera ventana hasta la última; la parte del tiempo de ranura que quedó ociosa fue del 0 % al 2.4 %.

Por eso el contenedor de producción mantiene 2 ranuras de 8 hilos con lotes de 8, el plan que el motor hace por sí mismo; el cambio es que ahora lo hace con cifras medidas, de modo que nunca planifica la tercera ranura.

## Hilos que giran en vacío

PyTorch y CTranslate2 ejecutan sus hilos con OpenMP. Por defecto, un hilo de OpenMP que ha terminado su parte no se duerme: gira un tiempo esperando la siguiente operación y sigue listo para ejecutarse. El decodificador de una transcripción ejecuta miles de operaciones pequeñas, así que los hilos de una ranura casi nunca duermen. `OMP_WAIT_POLICY=PASSIVE` hace que duerman mientras esperan.

| Ejecución | Política | Horas de audio por hora | Núcleos ocupados | Hilos listos para ejecutarse |
|---|---|---|---|---|
| 1 ranura de 8 hilos, 20 minutos | Por defecto | 17.7 | 7.7 | 7.7 |
| 1 ranura de 8 hilos, 20 minutos | `PASSIVE` | 16.6 | 4.2 | 4.2 |
| 1 ranura de 8 hilos, 20 minutos | `ACTIVE` | 20.7 | 7.7 | 7.8 |
| 3 × 6, lotes de 8, la cola | Por defecto | 30.8 | 16.7 | 17.2 |
| 3 × 6, lotes de 8, la cola | `PASSIVE` | 29.7 | 9.8 | 10.5 |
| El plan del motor, 2 × 8, la cola, primera pareja | Por defecto | 27.1 | 15.1 | 15.3 |
| El plan del motor, 2 × 8, la cola, primera pareja | `PASSIVE` | 24.7 | 8.2 | 8.9 |
| El plan del motor, 2 × 8, la cola, segunda pareja | `PASSIVE` | 38.9 | 8.3 | 8.7 |
| El plan del motor, 2 × 8, la cola, segunda pareja | Por defecto | 40.1 | 15.3 | 15.4 |
| El plan del motor, 2 × 8, la cola, tercer bloque | `GOMP_SPINCOUNT=10000` | 43.9 | 12.5 | 12.7 |
| El plan del motor, 2 × 8, la cola, tercer bloque | `PASSIVE` | 40.7 | 8.3 | 8.4 |
| El plan del motor, 2 × 8, la cola, tercer bloque | Por defecto | 41.0 | 15.4 | 15.5 |
| El plan del motor, 2 × 8, la cola, tercer bloque | `GOMP_SPINCOUNT=10000` | 44.5 | 12.6 | 12.7 |

Con hilos que duermen, una ranura de 8 hilos usa 4.2 núcleos en lugar de 7.7 con un 6 % menos de velocidad, y tres ranuras ponen 10.5 hilos en la carga del nodo en lugar de 17.2 con un 3.5 % menos. Con el plan del contenedor de producción, dos parejas de ejecuciones seguidas dieron un 3 % y un 9 % menos de velocidad con un 43 % menos de núcleos ocupados y de hilos listos para ejecutarse: de 8.2 a 8.9 en lugar de 15.1 a 15.4. En un nodo compartido con otros servicios, que llegó a una carga de 45 con 30 núcleos, esos 7 hilos vuelven al resto. Ningún entorno de ejecución gira en vacío una vez terminado el trabajo: después de cada cola el motor usó 0.01 núcleos.

El giro en vacío por defecto de OpenMP ni siquiera es el más rápido: un hilo que gira quita el otro hilo de su núcleo a un hilo que trabaja. Un giro corto, `GOMP_SPINCOUNT=10000` (una décima de milisegundo en lugar de unos tres), fue entre un 7 % y un 9 % más rápido que ambos, con 12.6 núcleos ocupados. Por núcleo ocupado, los hilos que duermen hacen más trabajo: 4.9 horas de audio por hora y núcleo, frente a 3.5 con el giro corto y 2.7 por defecto. El motor duerme por defecto porque comparte su nodo; en un nodo propio, `GOMP_SPINCOUNT=10000` en su entorno cambia 4 núcleos ocupados más por un 8 % más de velocidad (un `GOMP_SPINCOUNT` explícito prevalece sobre la política).

Las sesiones de ONNX Runtime con varios hilos (Parakeet y Canary) tampoco giran ahora en vacío (`session.intra_op.allow_spinning` 0). No se midieron aquí: no son el modelo predeterminado. El detector de voz usa un solo hilo y no tiene equipo que gire.

### Memoria de malloc

Limitar a dos los conjuntos de memoria de la biblioteca de C (`MALLOC_ARENA_MAX=2`) dejó la memoria anónima máxima de 3 × 6 con lotes de 8 donde estaba, 4882 MiB frente a entre 4799 y 5612 MiB, a 31.2 horas por hora. La memoria de una ranura es memoria que usa PyTorch, no memoria que retiene la biblioteca, así que el ajuste no se adoptó.

## Una cola larga

Veinticuatro medios a la vez, 540 minutos en total (seis de 60, seis de 20 y doce de 5 minutos), a través del motor con este cambio y su propio plan, 2 ranuras de 8 hilos:

| Medida | Resultado |
|---|---|
| Horas de audio por hora | 31.0: los 540 minutos en 17.4 minutos |
| Núcleos ocupados, hilos listos para ejecutarse | 8.6 y 9.3 |
| Tiempo de ranura ocioso mientras había trabajo esperando | 0 %; ninguna llamada rechazada por motor lleno |
| Memoria anónima, máxima | 4643 MiB; `memory.peak` 5391 MiB de 6144 |
| Memoria anónima tras cada cuarta solicitud | 2754, 3055, 3105, 2993, 3149, 3409 MiB, y 2997 MiB una vez terminada la cola: se mueve con el trabajo y no crece |
| Caché de audio en disco | Como máximo 266 MiB en 4 archivos (los medios que se preparan y se transcriben); nada al terminar la cola |
| Espera de una solicitud hasta su primera ventana | 509 s de media, 1023 s como máximo: las solicitudes del final de la cola esperan a las ranuras, como pretenden el reparto equitativo y la reserva preparada |

## Medios sin idioma

Cuando una solicitud no da idioma, el carril de análisis dice el idioma de cada región a partir de sus primeros 10 segundos. Con el modelo predeterminado lo hace Cohere Transcribe con los 2 hilos del carril; el motor puede cargar Whisper tiny para ello (`ENGINE_LANGUAGE_MODEL=whisper-tiny`).

| Medio de una hora, sin idiomas | Tiempo para decir los idiomas | Memoria del carril |
|---|---|---|
| Los dice Cohere Transcribe | 214.8 s | 691 MiB |
| Los dice Whisper tiny | 24.5 s | 234 MiB, y 192 MB más para sus pesos |

Las dos ranuras transcriben una hora en unos 140 segundos, así que cuando Cohere Transcribe dice los idiomas es el carril de análisis, no las ranuras, quien marca el ritmo: una cola de 160 minutos sin idiomas trabajó a 13.7 horas de audio por hora, con las ranuras ociosas el 23 % del tiempo y medios esperando hasta 468 s a ser analizados. La misma cola con Whisper tiny diciendo los idiomas trabajó a 37.5 horas de audio por hora, sin ninguna ranura ociosa: el carril dijo los idiomas de una hora en entre 12.7 y 15.9 s. Con su propia cifra para el carril de análisis (`analysis_memory_mb` 256), cargar Whisper tiny junto a Cohere Transcribe mantiene las 2 ranuras del contenedor de producción (5184 MiB planificados de 5529). Esta página mide velocidad, no exactitud: el [estudio de identificación del idioma](page:studies/language-identification) encontró Whisper tiny tan exacto como los detectores mayores a partir de 10 segundos de habla, y que Cohere Transcribe acierta más en los tramos cortos de las clases completas.

Para conservar la exactitud de Cohere Transcribe y acortar esa espera, dé 4 hilos al carril. Dos clases de 27.2 y 22.5 minutos, una después de la otra, en un contenedor de 20 núcleos y 6 GiB con `LANGUAGE_CANDIDATES=es,en,fr,pt,it`:

| Quién dice los idiomas | Plan | Tiempo para decir los idiomas | Tiempo para transcribir | Memoria máxima |
|---|---|---|---|---|
| Cohere Transcribe, 2 hilos (por defecto) | 2 ranuras de 8 hilos | 69.4 s y 44.2 s | 44 s y 34 s | 4348 MiB |
| Cohere Transcribe, `ENGINE_ANALYSIS_THREADS=4` | 2 ranuras de 7 hilos | 38.9 s y 24.7 s | 42 s y 33 s | 4181 MiB |
| Whisper tiny, 2 hilos | 2 ranuras de 8 hilos | 6.8 s y 4.0 s | 53 s y 35 s | 4247 MiB |

Con 4 hilos, el carril dice los idiomas de estas clases en poco más de la mitad de tiempo. El texto es el mismo que con 2 hilos. Con Whisper tiny, la primera clase cayó en un bucle de repetición y dejó dos tramos para revisar; con Cohere Transcribe, ninguna de las dos.

Dos clases una después de la otra no muestran lo que hace una cola llena. Doce clases enviadas a la vez, 4.13 horas de audio, en el mismo contenedor:

| | Whisper tiny, cualquier idioma, 2 hilos | Cohere Transcribe, `LANGUAGE_CANDIDATES=es,en,fr,pt,it`, `ENGINE_ANALYSIS_THREADS=4` |
|---|---|---|
| Plan | 2 ranuras de 8 hilos | 2 ranuras de 7 hilos |
| Tiempo de la cola | 414 s | 560 s |
| Audio por hora | 35.9 h | 26.6 h |
| Ranuras ociosas | 6 % | 22 % |
| Tiempo para decir los idiomas de una clase | De 2.9 a 12 s | De 20 a 78 s |
| Clases con un idioma que nadie habla en ellas | 4 de 12 | 0 de 12 |

El carril sigue marcando el ritmo de una cola llena: la exactitud de Cohere Transcribe cuesta ahí un 35 % más de tiempo. Una solicitud que da su idioma se salta este paso y no paga nada.

Fijar 8 hilos por ranura junto a esos 4 hilos de análisis (`ENGINE_SLOTS=2`, `ENGINE_THREADS_PER_SLOT=8`, `ENGINE_BATCH_SIZE=8`) no cambia el ritmo: la cola tardó 537 s y 565 s en dos ejecuciones, frente a 546 s y 560 s con los 7 hilos del plan, y las ranuras estuvieron igual de ociosas. El motor ocupó como máximo 4390 MiB de memoria anónima.

## Qué cambió en el motor

| Hallazgo | Cambio |
|---|---|
| El audio de un medio se leía entero, varias veces, para encontrar su voz; doce horas dejaban el motor sin memoria | El detector de voz lee la caché por trozos; el carril de análisis ocupa la misma memoria para cualquier duración |
| Los hilos de OpenMP giran en vacío entre las operaciones del decodificador | `OMP_WAIT_POLICY=PASSIVE` salvo que el entorno lo fije; sesiones de ONNX Runtime sin giro en vacío |
| Las cifras de memoria del plan no estaban medidas: 768 MB por transcripción donde una ocupa hasta 1.2 GiB, y la memoria de una transcripción para un carril de análisis que ocupa 705 MiB | `slot_memory_mb` 1280 y `analysis_memory_mb` 768 para Cohere Transcribe, 64 MB por descarga; `ENGINE_MEMORY_SHARE` 0.9, porque las cifras son picos |
| Whisper tiny como modelo de idioma se planificaba con la memoria de una transcripción, lo que dejaba un motor de 6 GiB en una ranura | `analysis_memory_mb` 256 para Whisper tiny |
| Las ranuras fijadas a mano podían superar la memoria sin aviso | La línea del registro con el plan da la memoria con la que cuenta y avisa cuando pasa del presupuesto |
