"""The audio of the media being transcribed, kept on disk while it is needed.

Only the 16 kHz mono PCM is kept, about 115 MB per hour, never the video. Each medium
is read in slices with a memory map, so a window costs the memory of its own regions.
A medium nobody used for `ttl_seconds` is removed.
"""

import shutil
import threading
import time
import uuid
from dataclasses import dataclass, field
from pathlib import Path

import numpy as np

from .media import SAMPLE_RATE, as_float
from .regions import Region


@dataclass
class CachedMedia:
    """A prepared medium."""

    media_id: str
    pcm: Path
    duration_seconds: float
    regions: list[Region] = field(default_factory=list)
    used_at: float = field(default_factory=time.monotonic)

    def samples(self, start: int, end: int) -> np.ndarray:
        """A slice of the audio as float32.

        :param start: First sample.
        :param end: Sample after the last.
        :returns: The samples.
        """
        data = self.pcm_map()
        return as_float(data[max(0, start):min(len(data), end)])

    def pcm_map(self) -> np.ndarray:
        """The whole audio as 16-bit PCM, mapped from its file and not read: whoever goes
        through it reads only what it looks at, so the memory does not grow with the medium.

        :returns: The samples, read-only.
        """
        return np.memmap(self.pcm, dtype="<i2", mode="r")


class MediaCache:
    """See the module."""

    def __init__(self, directory: Path, ttl_seconds: int) -> None:
        """
        :param directory: Where the audio is written.
        :param ttl_seconds: How long an unused medium is kept.
        """
        self.directory = directory
        self.ttl_seconds = ttl_seconds
        self._media: dict[str, CachedMedia] = {}
        self._lock = threading.Lock()
        directory.mkdir(parents=True, exist_ok=True)
        self._clear_leftovers()

    def _clear_leftovers(self) -> None:
        """Deletes what a previous process left in the directory.

        The index of the media lives in memory, so after a restart nothing on disk
        can be used again; the directory survives container restarts, and without
        this every restart would leave its media behind until the time to live.
        """
        for path in self.directory.glob("*"):
            if path.is_dir():
                shutil.rmtree(path, ignore_errors=True)
            else:
                path.unlink(missing_ok=True)

    def new_path(self) -> tuple[str, Path]:
        """A fresh identifier and the file its audio goes to.

        :returns: The identifier and the path.
        """
        media_id = str(uuid.uuid4())
        return media_id, self.directory / f"{media_id}.pcm"

    def add(self, media: CachedMedia) -> None:
        """Keeps a prepared medium.

        :param media: The medium.
        """
        with self._lock:
            self._media[media.media_id] = media

    def get(self, media_id: str) -> CachedMedia | None:
        """A prepared medium, touched so that it stays.

        :param media_id: Its identifier.
        :returns: The medium, or None.
        """
        with self._lock:
            media = self._media.get(media_id)
            if media:
                media.used_at = time.monotonic()
            return media

    def remove(self, media_id: str) -> bool:
        """Forgets a medium and deletes its audio.

        :param media_id: Its identifier.
        :returns: Whether it was there.
        """
        with self._lock:
            media = self._media.pop(media_id, None)
        if media:
            media.pcm.unlink(missing_ok=True)
        return media is not None

    def purge(self) -> int:
        """Removes the media unused for longer than the time to live, and stray files.

        :returns: How many media were removed.
        """
        limit = time.monotonic() - self.ttl_seconds
        with self._lock:
            stale = [media_id for media_id, media in self._media.items() if media.used_at < limit]
            known = {media.pcm.name for media in self._media.values()}
        for media_id in stale:
            self.remove(media_id)
        for path in self.directory.glob("*"):
            if path.name not in known and time.time() - path.stat().st_mtime > self.ttl_seconds:
                if path.is_dir():
                    shutil.rmtree(path, ignore_errors=True)
                else:
                    path.unlink(missing_ok=True)
        return len(stale)

    def count(self) -> int:
        """How many media are kept.

        :returns: The count.
        """
        with self._lock:
            return len(self._media)

    @staticmethod
    def seconds_to_samples(milliseconds: int) -> int:
        """A position in milliseconds as a sample index.

        :param milliseconds: The position.
        :returns: The sample.
        """
        return int(milliseconds * SAMPLE_RATE / 1000)
