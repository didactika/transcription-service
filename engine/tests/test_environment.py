import os
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
NAMES = ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "TOKENIZERS_PARALLELISM", "RAYON_NUM_THREADS", "OMP_WAIT_POLICY")


def environment_after_import(**given: str) -> dict[str, str]:
    """The thread variables a fresh process has once it imported the engine."""
    environment = {name: value for name, value in os.environ.items() if name not in NAMES} | given
    script = f"import os, speech_engine; print(','.join(os.environ.get(name, '') for name in {NAMES!r}))"
    output = subprocess.run([sys.executable, "-c", script], cwd=ROOT, env=environment, capture_output=True, text=True, check=True).stdout
    return dict(zip(NAMES, output.strip().split(",")))


def test_the_engine_keeps_unplanned_libraries_on_one_thread_and_openmp_threads_asleep_while_they_wait():
    assert environment_after_import() == {"OMP_NUM_THREADS": "1", "OPENBLAS_NUM_THREADS": "1", "TOKENIZERS_PARALLELISM": "false",
                                          "RAYON_NUM_THREADS": "1", "OMP_WAIT_POLICY": "PASSIVE"}


def test_a_value_set_in_the_environment_wins():
    assert environment_after_import(OMP_WAIT_POLICY="ACTIVE")["OMP_WAIT_POLICY"] == "ACTIVE"
