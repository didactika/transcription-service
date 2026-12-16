---
title: Rendimiento de la cola y la base de datos
summary: Lo que cuestan en la base de datos, en procesador y en memoria la cola, las reclamaciones y los procesos del plano de control con miles de peticiones esperando, cómo se midió, qué se cambió por ello y qué ajustes se siguen para producción.
order: 95
---

El motor transcribe; todo lo demás es una cola en PostgreSQL que leen y escriben cuatro procesos. Esta página recoge lo que cuesta esa cola cuando llega de golpe un lote de peticiones, cómo se midió, qué se cambió a raíz de las mediciones y qué fijar en producción.

## Cómo se midió

| Elemento | Valor |
|---|---|
| Base de datos | PostgreSQL 17 en un contenedor propio, limitado a 4 núcleos |
| Bus | RabbitMQ 4 en un contenedor sobre los mismos 4 núcleos |
| Motor | Un motor falso con la interfaz de `engine/v1`: 4 huecos, 120 ms para preparar un medio, 80 ms por ventana, sin modelo |
| Procesos | Los cuatro procesos del plano de control, compilados desde el repositorio, con los valores de `.env.example` |
| Volúmenes | 2 000, 20 000 y 100 000 filas en `process_queue` y otras tantas peticiones: un 40 % esperando su turno, 16 en el circuito con 60 ventanas cada una y el resto terminadas a lo largo de los periodos de retención |

Se tomaron dos clases de medida:

- **Cada sentencia por separado.** Cada sentencia que los procesos ejecutan a menudo (las reclamaciones, los recuentos, el barrido de concesiones, la escritura de un resultado, los borrados de retención, los listados de la API, la bandeja de salida y la de entrada del bus) se ejecutó con `EXPLAIN (ANALYZE, BUFFERS)` cinco veces en cada volumen; las tablas dan la mediana. «Antes» es el código de la versión 1.0.0 con los valores por defecto de PostgreSQL; «después» es esta versión, cuyas conexiones se abren con `jit=off`.
- **Los procesos ante un lote.** Una base de datos con las últimas migraciones, de 30 a 60 segundos en reposo, después 2 000 órdenes `transcribe_media` enviadas a la vez al bus, hasta que todas terminaron y se publicó cada evento, y otros 30 segundos en reposo. Cada proceso anotó su procesador y su memoria cada segundo, y `pg_stat_statements` cada sentencia.

## Las sentencias

Milisegundos, mediana de cinco ejecuciones, con 2 000 / 20 000 / 100 000 filas. Entre dos series sobre los mismos datos las medianas se movieron hasta un tercio; las diferencias que importan son de diez veces y más.

| Sentencia | Antes | Después | Qué cambió |
|---|---|---|---|
| Reclamar una ventana | 9,0 / 63 / 541 | 2,9 / 2,3 / 2,4 | Una sola pasada sobre las ventanas en curso o vencidas en lugar de un recuento por candidata; sin JIT |
| Reclamar un plan, circuito lleno | 1,4 / 9,1 / 88 | 1,3 / 6,4 / 29 | Sin JIT; la petición del primer plan y la de los reclamados, leídas por su clave |
| Reclamar un plan, con sitio en el circuito | 3,9 / 27 / 224 | 2,0 / 6,7 / 29 | El primer plan en cola se busca una vez por reclamación en lugar de preguntarlo para cada candidato |
| Reclamar todos los tipos del worker en una sola sentencia (`claimEach`) | Una sentencia por tipo | 6,3 / 12 / 45 | Las reclamaciones de cada tipo juntas, en una sentencia y un commit |
| Reclamar un tipo sin nada vencido | 0,3 / 0,4 / 0,3 | 0,4 / 0,4 / 0,4 | Igual; se pregunta mucho menos a menudo (abajo) |
| Recuento del trabajo en espera (línea de registro, una vez por minuto) | 0,3 / 1,1 / 4,6 | 0,5 / 1,0 / 3,8 | Igual |
| Recuperar concesiones caducadas | 0,2 / 0,1 / 0,2 | 0,2 / 0,2 / 0,2 | Igual |
| Resultado de un trabajo | 0,2 / 0,3 / 0,3 | 0,3 / 0,3 / 0,2 | La misma sentencia, sin un `BEGIN` y un `COMMIT` propios |
| Planes de peticiones que se quedaron sin él (una vez por minuto) | 1,4 / 17 / 159 | 1,4 / 24 / 116 | Igual; lee todas las peticiones en cola, una vez por minuto |
| Métricas: cifras del bus de la última hora | 0,3 / 1,3 / 12 | 0,3 / 0,3 / 0,2 | Leídas en el espacio de nombres del servicio, por `(namespace, timestamp)` |
| Cola por tipo y estado | 0,5 / 2,2 / 16 | 0,6 / 3,1 / 7,8 | Igual; solo cuenta los trabajos que esperan, corren o fallaron, y reutiliza el recuento cinco segundos |
| Bandeja de salida: siguientes eventos que publicar | 0,4 / 1,1 / 7,1 | 0,4 / 1,2 / 5,0 | Igual |
| Bandeja de entrada: una orden recibida | 0,2 / 0,2 / 0,2 | 0,2 / 0,2 / 0,2 | Igual |
| Listado, primera página con su recuento | 0,4 / 1,4 / 11 | 0,3 / 1,5 / 6,5 | Igual |
| Listado por cursor | 0,4 / 0,3 / 0,5 | 0,4 / 0,5 / 0,4 | Igual |
| Listado de las fallidas | 0,2 / 1,0 / 6,8 | 0,3 / 1,7 / 3,7 | Igual |
| Retención, un lote de 5 000 trabajos terminados | 0,5 / 3,4 / 21 | 0,5 / 4,0 / 14 | Igual |
| Retención, un lote de 5 000 eventos publicados | 1,4 / 12 / 57 | 2,5 / 17 / 35 | Igual |

Tres hallazgos explican casi toda la tabla:

- **JIT.** PostgreSQL compila una sentencia a código máquina cuando el planificador calcula que cuesta más que `jit_above_cost`. Las reclamaciones de este servicio tienen subconsultas que el planificador valora como si se ejecutaran una vez por fila, así que cruzaban esa línea y se compilaban en cada llamada: con 100 000 filas, reclamar una ventana pasaba 13 ms ejecutándose y 450 ms compilándose. Las sentencias de una cola son cortas y se ejecutan miles de veces; compilarlas nunca compensa.
- **Preguntas por candidato.** La reclamación antigua de una ventana contaba, para cada candidata que miraba, las ventanas de la misma petición; la de un plan preguntaba, para cada plan en cola, si otro iba antes. Las dos crecían con la cola multiplicada por la cola. Ahora las dos se calculan una vez por reclamación.
- **Estadísticas tomadas antes de un lote.** Un lote de 2 000 peticiones es un pequeño porcentaje de una tabla que guarda un mes, por debajo del diez por ciento tras el que PostgreSQL vuelve a analizar una tabla por defecto. Con las estadísticas viejas el planificador creía que había pocas peticiones en cola y cruzaba cada plan con cada petición en cola: una reclamación de 160 ms en lugar de 4. El estado de una petición se lee ahora por su clave, una fila por plan, y la cola y las tablas que actualizan sus trabajos se analizan cuando cambia un 2 % de sus filas.

Los borrados de retención y la búsqueda de peticiones sin plan leen tablas enteras y se dejaron como estaban: se ejecutan una vez por hora y una vez por minuto, tardan milisegundos, y un índice para ellos lo pagaría cada escritura de la bandeja de salida y de la cola.

## Los procesos ante un lote

PostgreSQL tuvo sus datos en memoria en estas dos ejecuciones, para que un commit cueste lo que cuesta en un disco rápido. En el volumen del equipo de pruebas un volcado a disco tardaba 10 ms, y las dos versiones quedaban entonces limitadas por sus commits: 767 segundos antes y 720 después para las 2 000 transcripciones, mientras el tiempo que la base de datos pasaba ejecutando sentencias bajaba de 186,6 a 65,9 ms por segundo. «Antes» es la versión 1,0.0; «después» es esta versión. La memoria es la memoria residente de cada proceso, medida en Windows.

| Medida | Antes | Después |
|---|---|---|
| Tiempo hasta completar las 2 000 | 301 s | 185 s |
| Uso de los huecos del motor | 44 % | 72 % |
| Sentencias por transcripción | 135 | 95 |
| Tiempo de ejecución en la base de datos por transcripción | 73,4 ms | 12,7 ms |
| Procesador del contenedor de PostgreSQL, media | 81 % | 56 % |
| Errores de reconexión del publicador | 298 | 0 |
| Sentencias por segundo en reposo | 1,8 | 0,7 |

| Proceso | Procesador en reposo | Memoria en reposo | Procesador bajo el lote, media / p95 | Memoria bajo el lote | Montón de JavaScript bajo el lote |
|---|---|---|---|---|---|
| `api` | 0,3 % | 148 MiB | 1,6 / 5 % | 243 MiB | 88 MiB |
| `worker` | 0,4 % | 150 MiB | 39,9 / 55 % | 346 MiB | 187 MiB |
| `publisher` | 0,2 % | 140 MiB | 2,2 / 6 % | 258 MiB | 95 MiB |
| `subscriber` | 0,3 % | 145 MiB | 1,2 / 2 % | 250 MiB | 83 MiB |

## Qué cambió

| Cambio | Por qué |
|---|---|
| Cada conexión se abre con `jit=off` | Vea JIT arriba. No se fija con `pgbouncer=true`, porque PgBouncer rechaza las opciones de arranque, ni cuando la dirección trae sus propias `options` |
| El pool toma su tamaño y su espera de `DB_CONNECTION_LIMIT` y `DB_POOL_TIMEOUT`, o de `connection_limit` y `pool_timeout` de la dirección | `pg` ignoraba los dos: cada proceso abría diez conexiones, dijera lo que dijera `DB_CONNECTION_LIMIT`, y una consulta esperaba una sin fin |
| Reclamar una ventana calcula la parte de cada petición en una sola pasada | La parte es la misma; el coste ya no depende de cuántas ventanas esperan |
| Reclamar un plan busca una vez el primer plan en cola, estado por estado a lo largo del índice de reclamación, y lee la petición de un plan por su clave | Una reclamación deja entrar un plan, como antes, con un coste que crece con los planes en cola y no con su cuadrado, digan lo que digan las estadísticas |
| Una pasada no vuelve a preguntar, durante `refillMs`, por un tipo de trabajo que se quedó corto | Preguntar por cada tipo después de cada trabajo terminado era una sentencia por tipo y por trabajo para nada. Cada ruta nombra los tipos que alimenta (`feeds`), por los que se vuelve a preguntar en cuanto termina uno de sus trabajos: un plan alimenta ventanas, un montaje y liberaciones de medios; una ventana y un montaje alimentan planes, porque hacen sitio en el circuito |
| El resultado de un trabajo es una sola sentencia | Una transacción alrededor de una sola sentencia costaba un `BEGIN` y un `COMMIT` por trabajo |
| Un worker reclama todos los tipos de trabajo en una sola sentencia (`claimEach`) y escribe juntos, en otra, los resultados de los trabajos que terminaron (`saveMany`) | Una sentencia y un commit por tipo y por trabajo pasaron a ser uno por cada mirada a la cola; un trabajo fallido se sigue escribiendo solo, en la transacción que hace fallar aquello a lo que pertenece |
| La bandeja de salida se reclama en una sola sentencia y las publicaciones confirmadas se escriben juntas (`BatchedOutbox`); los eventos de métricas del bus se escriben por lotes (`BatchedMetricsSink`) | El conector leía ocho veces el lote, reclamaba cada fila con su propio `UPDATE`, completaba cada una con otro y escribía cada métrica con su propio `INSERT` |
| El publicador solo vuelve a conectar cuando su conexión está caída (`SteadyEventPublisher`) | La biblioteca cerraba y reabría la conexión por cada mensaje que el broker devolvía por no tener cola enlazada, que es cada evento que nadie escucha: cientos de reconexiones y errores de latido en un lote |
| Las métricas leen las cifras del bus en el espacio de nombres del servicio, y las llamadas al motor por un índice nuevo sobre `engine_call.updated_at` | Cada lectura de métricas leía todas las cifras y todas las llamadas guardadas |
| Se elimina el índice `process_queue_window_request_idx` | Ya nada lo lee, y cada escritura de una ventana lo pagaba |
| `process_queue`, `request`, `media_window`, `outbox_events` e `inbox_events` se analizan cuando cambia un 2 % de sus filas y se limpian cuando cambia un 5 % | Vea las estadísticas arriba; además, las filas muertas de las actualizaciones no se acumulan en el índice de reclamación |

Los índices nuevos y el eliminado se construyen con `CONCURRENTLY`, cada uno en su propia migración, para que una migración nunca bloquee a los workers sobre una cola de tamaño de producción.

## Ajustes para producción

| Ajuste | Valor | Por qué |
|---|---|---|
| Límite de memoria de `worker` | 768 MiB | Durante el lote el worker usó como mucho 346 MiB, 187 MiB de ellos de montón de JavaScript. Node 24 en un contenedor fija su límite de montón en la mitad del límite de memoria, más o menos (259 MiB con 512 MiB, 432 con 768 MiB, 560 con 1 GiB, 864 con 1,5 GiB): 768 MiB deja el doble del montón que usó |
| Límite de memoria de `api`, `publisher` y `subscriber` | 512 MiB | Usaron como mucho 258 MiB, con un montón de 95 MiB como mucho |
| Memoria pedida por cada proceso | 192 MiB, 256 MiB para `worker` | Cada proceso ocupaba unos 150 MiB en reposo; pedir menos de lo que un proceso ocupa en reposo deja al planificador colocar más de lo que cabe en el nodo |
| Procesador | Lo pedido como está, sin límite | En reposo, cada proceso usó menos de un 1 % de un núcleo; durante el lote el worker usó un 40 % de uno |
| `NODE_OPTIONS` | Sin fijar | El límite de montón por defecto ya sigue al límite de memoria del contenedor |
| `DB_CONNECTION_LIMIT` | 10, el valor por defecto | Diez conexiones por proceso bastaron para el lote; súbalo solo para un worker cuyo motor tenga muchos más huecos |
| PostgreSQL | `jit=off` lo pone el servicio; detrás de PgBouncer, `ALTER ROLE ... SET jit = off` | Vea JIT arriba |
| Disco de PostgreSQL | Mídalo con `pg_test_fsync` | Cada trabajo termina en unos pocos commits; con 10 ms por volcado la cola no podía ir más deprisa que las cifras de arriba, hiciera lo que hiciera el código |
| `WORKER_POLL_MIN_MS`, `WORKER_POLL_MAX_MS`, `PUBLISH_INTERVAL_MS` | Como están (500, 5000, 2000) | En reposo, los cuatro procesos juntos ejecutaron menos de una sentencia por segundo |

## Repetir la medición

Las cifras de arriba salen de scripts que se guardan fuera del repositorio, que llenan una base de datos con los volúmenes de arriba y repiten las sentencias del código con `EXPLAIN (ANALYZE, BUFFERS)`. Para medir un despliegue tal como está, lea `pg_stat_statements` durante un lote: las reclamaciones (`WITH "candidates" AS MATERIALIZED`) deben quedarse en milisegundos de una cifra, y `SHOW jit` en una conexión del servicio debe responder `off`.
