"""Admission control: the engine takes only the work that fits.

There are as many slots as the plan of the machine allows. A request that finds no free
slot is refused at once with 429 and a `Retry-After`, and the control plane puts the job
back in its queue without spending an attempt: work waits in the queue, never in the
memory of the engine.

Three kinds of slot are kept apart: the slots that transcribe, the downloads that read a
medium into audio, and the lanes that find its speech and language. A medium refused for
lack of a download is not started; one already downloaded waits for its analysis rather
than being thrown away.
"""

import threading
from contextlib import contextmanager
from typing import Iterator

from .errors import EngineError


class Slots:
    """See the module."""

    def __init__(self, count: int) -> None:
        """
        :param count: How many tasks may run at once.
        """
        self.count = count
        self._semaphore = threading.BoundedSemaphore(count)
        self._busy = 0
        self._lock = threading.Lock()

    @contextmanager
    def take(self) -> Iterator[None]:
        """Holds a slot while the block runs.

        :raises EngineError: 429 `engine_full` when no slot is free.
        """
        if not self._semaphore.acquire(blocking=False):
            raise EngineError(429, "engine_full", "Every slot is busy", retryable=True)
        with self._lock:
            self._busy += 1
        try:
            yield
        finally:
            with self._lock:
                self._busy -= 1
            self._semaphore.release()

    @contextmanager
    def wait(self, timeout_seconds: float) -> Iterator[None]:
        """Holds a slot while the block runs, waiting for one to be free.

        For work already under way that only needs its turn, such as a medium already
        downloaded waiting to be analysed: refusing it would throw the download away.

        :param timeout_seconds: How long to wait at most.
        :raises EngineError: 429 `engine_full` when no slot was free in time.
        """
        if not self._semaphore.acquire(timeout=timeout_seconds):
            raise EngineError(429, "engine_full", "Every slot is busy", retryable=True)
        with self._lock:
            self._busy += 1
        try:
            yield
        finally:
            with self._lock:
                self._busy -= 1
            self._semaphore.release()

    @property
    def free(self) -> int:
        """Slots free now."""
        with self._lock:
            return self.count - self._busy
