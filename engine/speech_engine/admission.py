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
import time
from contextlib import contextmanager
from typing import Iterator

from .errors import EngineError, client_gone
from .protocols import Cancelled

WAIT_STEP_SECONDS = 0.25
"""How often a wait looks whether its caller went away."""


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
    def wait(self, timeout_seconds: float, cancelled: Cancelled | None = None) -> Iterator[None]:
        """Holds a slot while the block runs, waiting for one to be free.

        For work already under way that only needs its turn, such as a medium already
        downloaded waiting to be analysed: refusing it would throw the download away. With
        a caller that may go away, the wait goes in short steps and stops as soon as it has.

        :param timeout_seconds: How long to wait at most.
        :param cancelled: Tells whether the caller went away; never when omitted.
        :raises EngineError: 429 `engine_full` when no slot was free in time, 499
            `client_gone` when the caller went away while waiting.
        """
        deadline = time.monotonic() + timeout_seconds
        while True:
            if cancelled is not None and cancelled():
                raise client_gone()
            remaining = max(0.0, deadline - time.monotonic())
            if self._semaphore.acquire(timeout=remaining if cancelled is None else min(remaining, WAIT_STEP_SECONDS)):
                break
            if time.monotonic() >= deadline:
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
