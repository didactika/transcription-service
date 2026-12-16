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
"""

import os

__version__ = "1.0.0"

SINGLE_THREADED = {"OMP_NUM_THREADS": "1", "OPENBLAS_NUM_THREADS": "1", "TOKENIZERS_PARALLELISM": "false", "RAYON_NUM_THREADS": "1"}
"""Libraries the plan gives no threads to, kept on one thread."""

for _name, _value in SINGLE_THREADED.items():
    os.environ.setdefault(_name, _value)
