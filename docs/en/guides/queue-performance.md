---
title: Queue and database performance
summary: What the queue, the claims and the processes of the control plane cost in the database, in processor and in memory with thousands of requests waiting, how it was measured, what was changed because of it and which settings follow for production.
order: 95
---

The engine does the transcribing; everything else is a queue in PostgreSQL that four processes read and write. This page holds what that queue costs when a bulk of requests arrives at once, how it was measured, what was changed because of the measurements and what to set in production.

## How it was measured

| Item | Value |
|---|---|
| Database | PostgreSQL 17 in a container of its own, limited to 4 cores |
| Broker | RabbitMQ 4 in a container on the same 4 cores |
| Engine | A fake engine with the interface of `engine/v1`: 4 slots, 120 ms to prepare a medium, 80 ms per window, no model |
| Processes | The four processes of the control plane, built from the repository, with the values of `.env.example` |
| Volumes | 2 000, 20 000 and 100 000 rows in `process_queue` and as many requests, 40 % of them waiting for their turn, 16 in the pipeline with 60 windows each, the rest finished over the retention periods |

Two kinds of measurement were taken:

- **Each statement on its own.** Every statement the processes run often (the claims, the counts, the lease sweep, the writes of a result, the retention deletes, the lists of the API, the outbox and inbox of the bus) was run with `EXPLAIN (ANALYZE, BUFFERS)` five times on each volume; the tables give the median. Before means the code of version 1.0.0 with PostgreSQL's defaults; after means this version, whose connections open with `jit=off`.
- **The processes under a bulk.** A database of the latest migrations, 30 to 60 seconds idle, then 2 000 orders `transcribe_media` sent at once to the bus, until all were completed and every event was published, then 30 seconds idle again. Each process recorded its processor and its memory every second, and `pg_stat_statements` every statement.

## The statements

Milliseconds, median of five runs, at 2 000 / 20 000 / 100 000 rows. Between two series on the same data the medians moved by up to a third; the differences that matter are of ten times and more.

| Statement | Before | After | What changed |
|---|---|---|---|
| Claim of a window | 9.0 / 63 / 541 | 2.9 / 2.3 / 2.4 | One pass over the windows running or due instead of a count per candidate; no JIT |
| Claim of a plan, pipeline full | 1.4 / 9.1 / 88 | 1.3 / 6.4 / 29 | No JIT; the request of the first plan and of the claimed ones read by its key |
| Claim of a plan, room in the pipeline | 3.9 / 27 / 224 | 2.0 / 6.7 / 29 | The first queued plan found once per claim instead of asked of every candidate |
| Claim of every kind of the worker in one statement (`claimEach`) | One statement per kind | 6.3 / 12 / 45 | The claims of each kind together, in one statement and one commit |
| Claim of a kind with nothing due | 0.3 / 0.4 / 0.3 | 0.4 / 0.4 / 0.4 | Unchanged; asked for far less often (below) |
| Count of the waiting work (log line, once a minute) | 0.3 / 1.1 / 4.6 | 0.5 / 1.0 / 3.8 | Unchanged |
| Recovery of expired leases | 0.2 / 0.1 / 0.2 | 0.2 / 0.2 / 0.2 | Unchanged |
| Result of a job | 0.2 / 0.3 / 0.3 | 0.3 / 0.3 / 0.2 | The same statement, without a `BEGIN` and a `COMMIT` of its own |
| Plans of requests left without one (once a minute) | 1.4 / 17 / 159 | 1.4 / 24 / 116 | Unchanged; it reads every queued request, once a minute |
| Metrics: figures of the bus of the last hour | 0.3 / 1.3 / 12 | 0.3 / 0.3 / 0.2 | Read in the namespace of the service, along `(namespace, timestamp)` |
| Queue by type and status | 0.5 / 2.2 / 16 | 0.6 / 3.1 / 7.8 | Unchanged; counted only for the jobs that wait, run or failed, and reused for five seconds |
| Outbox: next events to publish | 0.4 / 1.1 / 7.1 | 0.4 / 1.2 / 5.0 | Unchanged |
| Inbox: an order received | 0.2 / 0.2 / 0.2 | 0.2 / 0.2 / 0.2 | Unchanged |
| List, first page with its count | 0.4 / 1.4 / 11 | 0.3 / 1.5 / 6.5 | Unchanged |
| List by cursor | 0.4 / 0.3 / 0.5 | 0.4 / 0.5 / 0.4 | Unchanged |
| List of the failed ones | 0.2 / 1.0 / 6.8 | 0.3 / 1.7 / 3.7 | Unchanged |
| Retention, one batch of 5 000 finished jobs | 0.5 / 3.4 / 21 | 0.5 / 4.0 / 14 | Unchanged |
| Retention, one batch of 5 000 published events | 1.4 / 12 / 57 | 2.5 / 17 / 35 | Unchanged |

Three findings explain most of the table:

- **JIT.** PostgreSQL compiles a statement to machine code when the planner estimates it costs more than `jit_above_cost`. The claims of this service have subqueries that the planner prices as if they ran once per row, so they crossed that line and were compiled at every call: at 100 000 rows, a claim of a window spent 13 ms running and 450 ms compiling. The statements of a queue are short and run thousands of times; compiling them never pays.
- **Questions per candidate.** The old claim of a window counted, for every candidate it looked at, the windows of the same request; the old claim of a plan asked, for every queued plan, whether another came before it. Both grew with the queue times the queue. Both are now worked out once per claim.
- **Statistics taken before a bulk.** A bulk of 2 000 requests is a few per cent of a table that keeps a month, below the ten per cent after which PostgreSQL analyzes a table again by default. With the old statistics the planner believed few requests were queued and joined every plan with every queued request: a claim of 160 ms instead of 4. The status of a request is now read by its key, one row per plan, and the queue and the tables its jobs update are analyzed after 2 % of their rows change.

The retention deletes and the plans of requests left without one read whole tables and were left as they are: they run once an hour and once a minute, take milliseconds, and an index for them would be paid by every write of the outbox and the queue.

## The processes under a bulk

PostgreSQL kept its data in memory for these two runs, so that a commit costs what it costs on a fast disk. On the volume of the workstation a flush to disk took 10 ms, and both versions were then bound by their commits: 767 seconds before and 720 after for the 2 000 transcriptions, while the time the database spent executing statements fell from 186.6 to 65.9 ms per second. Before is version 1.0.0; after is this version. Memory is the resident memory of each process, measured on Windows.

| Measure | Before | After |
|---|---|---|
| Time until the 2 000 were completed | 301 s | 185 s |
| Use of the slots of the engine | 44 % | 72 % |
| Statements per transcription | 135 | 95 |
| Execution time in the database per transcription | 73.4 ms | 12.7 ms |
| Processor of the PostgreSQL container, average | 81 % | 56 % |
| Reconnection errors of the publisher | 298 | 0 |
| Statements per second, idle | 1.8 | 0.7 |

| Process | Processor idle | Memory idle | Processor under the bulk, average / p95 | Memory under the bulk | JavaScript heap under the bulk |
|---|---|---|---|---|---|
| `api` | 0.3 % | 148 MiB | 1.6 / 5 % | 243 MiB | 88 MiB |
| `worker` | 0.4 % | 150 MiB | 39.9 / 55 % | 346 MiB | 187 MiB |
| `publisher` | 0.2 % | 140 MiB | 2.2 / 6 % | 258 MiB | 95 MiB |
| `subscriber` | 0.3 % | 145 MiB | 1.2 / 2 % | 250 MiB | 83 MiB |

## What changed

| Change | Why |
|---|---|
| Every connection opens with `jit=off` | See JIT above. Not set when `pgbouncer=true`, because PgBouncer refuses startup options, nor when the address sets `options` of its own |
| The pool takes its size and its wait from `DB_CONNECTION_LIMIT` and `DB_POOL_TIMEOUT`, or from `connection_limit` and `pool_timeout` of the address | `pg` ignored both: every process opened ten connections, whatever `DB_CONNECTION_LIMIT` said, and a query waited for one for ever |
| The claim of a window works out the share of every request in one pass | The share is the same; the cost no longer depends on how many windows wait |
| The claim of a plan finds the first queued plan once, status by status along the claim index, and reads the request of a plan by its key | One claim lets in one plan, as before, at a cost that grows with the queued plans and not with their square, whatever the statistics say |
| A pass does not ask again, within `refillMs`, for a kind of work that came back short | Asking for every kind after every job that ends was one statement per kind per job for nothing. Each route names the kinds it feeds (`feeds`), which are asked for again as soon as one of its jobs ends: a plan feeds windows, an assembly and media releases; a window and an assembly feed plans, because they make room in the pipeline |
| The result of a job is one statement | A transaction around a single statement cost a `BEGIN` and a `COMMIT` per job |
| A worker claims every kind of work in one statement (`claimEach`) and writes the results of the jobs that ended together in one (`saveMany`) | One statement and one commit per kind and per job became one per look at the queue; a failed job is still written on its own, in the transaction that fails what it belongs to |
| The outbox is claimed in one statement and the confirmed publications are written together (`BatchedOutbox`); the metric events of the bus are written in batches (`BatchedMetricsSink`) | The connector read eight times the batch, claimed each row with its own `UPDATE`, completed each with another, and wrote each metric with its own `INSERT` |
| The publisher reconnects only when its connection is down (`SteadyEventPublisher`) | The library closed and reopened the connection for every message the broker returned for having no queue bound, which is every event nobody listens to: hundreds of reconnections and heartbeat errors in a bulk |
| The metrics read the bus figures in the namespace of the service, and the engine calls along a new index on `engine_call.updated_at` | Every scrape read every figure and every call kept |
| The index `process_queue_window_request_idx` is dropped | Nothing reads it any more, and every write of a window paid for it |
| `process_queue`, `request`, `media_window`, `outbox_events` and `inbox_events` are analyzed after 2 % and vacuumed after 5 % of their rows change | See statistics above; the dead rows of the updates also stay out of the claim index |

The new and dropped indexes are built `CONCURRENTLY`, each in a migration of its own, so that a migration never blocks the workers on a queue of production size.

## Settings for production

| Setting | Value | Why |
|---|---|---|
| Memory limit of `worker` | 768 MiB | Under the bulk the worker used at most 346 MiB, of which 187 MiB of JavaScript heap. Node 24 in a container sets its heap limit to about half the memory limit (259 MiB at 512 MiB, 432 at 768 MiB, 560 at 1 GiB, 864 at 1.5 GiB): 768 MiB leaves twice the heap it used |
| Memory limit of `api`, `publisher` and `subscriber` | 512 MiB | They used at most 258 MiB, with at most 95 MiB of heap |
| Memory request of every process | 192 MiB, 256 MiB for `worker` | Every process held about 150 MiB idle; a request below what a process holds idle lets the scheduler place more than the node has |
| Processor | Requests as they are, no limit | Idle, each process used less than 1 % of a core; under the bulk the worker used about 40 % of one |
| `NODE_OPTIONS` | Not set | The default heap limit already follows the memory limit of the container |
| `DB_CONNECTION_LIMIT` | 10, the default | Ten connections per process were enough for the bulk; raise it only for a worker whose engine has many more slots |
| PostgreSQL | `jit=off` comes from the service; behind PgBouncer, `ALTER ROLE ... SET jit = off` | See JIT above |
| Disk of PostgreSQL | Measure it with `pg_test_fsync` | Every job ends in a few commits; at 10 ms per flush the queue could not go faster than the figures above, whatever the code |
| `WORKER_POLL_MIN_MS`, `WORKER_POLL_MAX_MS`, `PUBLISH_INTERVAL_MS` | As they are (500, 5000, 2000) | Idle, the four processes together ran less than one statement per second |

## Repeating the measurement

The figures above come from scripts kept outside the repository, which seed a database with the volumes above and replay the statements of the code with `EXPLAIN (ANALYZE, BUFFERS)`. To measure a deployment as it is, read `pg_stat_statements` during a bulk: the claims (`WITH "candidates" AS MATERIALIZED`) should stay in single milliseconds, and `SHOW jit` on a connection of the service should answer `off`.
