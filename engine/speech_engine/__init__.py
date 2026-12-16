"""Speech engine of transcription-service: turns the speech of a media into timed words.

It is called only by the control plane of the service, over the internal network, with a
token. It prepares a media (reads its audio, maps where there is speech and in which
language), then transcribes the speech regions it is given, with the model of each
language, as fast as the machine allows and never beyond its memory budget.

Every runtime the plan gives threads to (PyTorch, CTranslate2, ONNX Runtime) gets them
explicitly; every library it does not (the BLAS of NumPy, OpenMP left to itself, the
tokenizers) runs on one thread. That is set here, before any of them is imported, so that
nothing starts one thread per core of the host behind the plan; a value set in the
environment wins.

The threads of OpenMP (PyTorch and CTranslate2) wait for work asleep, not spinning: with
spinning, every thread of a slot stays runnable between the operations of the decoder, so a
slot of 8 threads kept 7.7 cores busy and 7.7 threads in the load of the node where 4.2 do the
work, for 1 % to 9 % more speed (see the study of the efficiency of the engine). An explicit
`GOMP_SPINCOUNT` wins over the policy: 10000, a short spin, was 8 % faster than sleeping on a node
of its own, with 4 more cores busy.
"""

import os

__version__ = "1.0.0"

SINGLE_THREADED = {"OMP_NUM_THREADS": "1", "OPENBLAS_NUM_THREADS": "1", "TOKENIZERS_PARALLELISM": "false", "RAYON_NUM_THREADS": "1",
                   "OMP_WAIT_POLICY": "PASSIVE"}
"""Libraries the plan gives no threads to, kept on one thread, and OpenMP threads that sleep while they wait."""

for _name, _value in SINGLE_THREADED.items():
    os.environ.setdefault(_name, _value)
