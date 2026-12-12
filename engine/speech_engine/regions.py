"""Speech regions of a media and the language of each one.

A medium may hold several languages: a lecture in one with quotations in another, a
panel in two. The language is identified region by region, not once per medium, and a
region too short to tell is given the language of what surrounds it, so that a single
foreign word does not break a sentence.
"""

from dataclasses import dataclass
from typing import Protocol

import numpy as np

from .media import SAMPLE_RATE


class SpeechDetector(Protocol):
    """Finds where there is speech in 16 kHz mono audio."""

    def regions(self, audio: np.ndarray, max_seconds: float) -> list[tuple[int, int]]:
        """Stretches of speech, in samples, none longer than `max_seconds`.

        :param audio: The samples.
        :param max_seconds: Longest region.
        :returns: (start, end) pairs, in order.
        """
        ...


class SileroDetector:
    """Voice activity detection with Silero VAD."""

    def regions(self, audio: np.ndarray, max_seconds: float) -> list[tuple[int, int]]:
        """See :class:`SpeechDetector`."""
        from . import vad

        options = vad.VadOptions(max_speech_duration_s=max_seconds, min_silence_duration_ms=500, speech_pad_ms=200)
        return [(int(item["start"]), int(item["end"])) for item in vad.get_speech_timestamps(audio, options)]


class EnergyDetector:
    """Speech where the signal is loud enough, in steps of a tenth of a second. Not a
    voice detector: it serves tests and media made of synthetic sound."""

    def __init__(self, threshold: float = 0.02) -> None:
        """
        :param threshold: Root mean square above which a step counts as sound.
        """
        self.threshold = threshold

    def regions(self, audio: np.ndarray, max_seconds: float) -> list[tuple[int, int]]:
        """See :class:`SpeechDetector`."""
        step = SAMPLE_RATE // 10
        loud = [float(np.sqrt(np.mean(audio[start:start + step] ** 2))) > self.threshold for start in range(0, len(audio), step)]
        regions: list[tuple[int, int]] = []
        start = None
        for index, on in enumerate(loud + [False]):
            if on and start is None:
                start = index * step
            elif not on and start is not None:
                regions.extend(split(start, min(index * step, len(audio)), max_seconds))
                start = None
        return regions


def split(start: int, end: int, max_seconds: float) -> list[tuple[int, int]]:
    """Cuts a region into pieces of at most `max_seconds`.

    :param start: First sample.
    :param end: Sample after the last.
    :param max_seconds: Longest piece.
    :returns: The pieces.
    """
    limit = int(max_seconds * SAMPLE_RATE)
    return [(position, min(position + limit, end)) for position in range(start, end, limit)]


@dataclass
class Region:
    """A stretch of speech and its language."""

    start: int
    end: int
    language: str | None = None
    confidence: float = 0.0

    @property
    def seconds(self) -> float:
        """Length of the region in seconds."""
        return (self.end - self.start) / SAMPLE_RATE

    def to_json(self) -> dict:
        """The region as the engine answers it.

        :returns: Milliseconds, language and confidence.
        """
        return {
            "start_ms": round(self.start * 1000 / SAMPLE_RATE),
            "end_ms": round(self.end * 1000 / SAMPLE_RATE),
            "language": self.language,
            "confidence": round(self.confidence, 3),
        }


def smooth(regions: list[Region], min_span_seconds: float) -> list[Region]:
    """Gives a region too short to tell the language of its neighbours: the one both
    share, or that of the longer one. A short region whose own language is that of one of
    its neighbours keeps it: it ends or starts a run of that language.

    :param regions: Regions with the language identified for each one, in order.
    :param min_span_seconds: Regions shorter than this take their neighbours' language.
    :returns: The same regions, smoothed.
    """
    for index, region in enumerate(regions):
        if region.seconds >= min_span_seconds:
            continue
        before = regions[index - 1] if index > 0 else None
        after = regions[index + 1] if index + 1 < len(regions) else None
        neighbours = [one for one in (before, after) if one is not None]
        if not neighbours:
            continue
        if before and after and before.language == after.language:
            region.language = before.language
        elif any(one.language == region.language for one in neighbours):
            continue
        else:
            region.language = max(neighbours, key=lambda one: one.seconds).language
    return regions


def summary(regions: list[Region], supported: set[str]) -> list[dict]:
    """The languages of a medium, the main one first.

    :param regions: Regions with their language.
    :param supported: Languages some model can transcribe.
    :returns: Each language with its seconds of speech, share and mean confidence.
    """
    total = sum(region.seconds for region in regions if region.language) or 1.0
    by_language: dict[str, list[Region]] = {}
    for region in regions:
        if region.language:
            by_language.setdefault(region.language, []).append(region)
    items = []
    for language, group in by_language.items():
        seconds = sum(one.seconds for one in group)
        confidence = sum(one.confidence * one.seconds for one in group) / seconds if seconds else 0.0
        items.append({
            "language": language,
            "speech_ms": round(seconds * 1000),
            "share": round(seconds / total, 3),
            "confidence": round(confidence, 3),
            "supported": language in supported,
        })
    return sorted(items, key=lambda item: item["speech_ms"], reverse=True)
