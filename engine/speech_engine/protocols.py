"""The contracts of the engine: what a speech model and a speech detector must offer."""

from typing import Callable, Literal, Protocol

import numpy as np

Word = tuple[float, float, str]
"""A timed word: start and end in seconds, and its text."""

TranscriptMode = Literal["verbatim", "clean"]
"""The style of a transcript: `verbatim` keeps fillers, false starts and repetitions; `clean` leaves them out."""

Cancelled = Callable[[], bool]
"""Tells whether whoever asked for a piece of work has gone away, so that the work stops."""


def never_cancelled() -> bool:
    """The :data:`Cancelled` of a caller that never goes away.

    :returns: Always false.
    """
    return False


class SpeechModel(Protocol):
    """A speech-to-text model loaded in the engine."""

    name: str
    languages: tuple[str, ...]
    identifies: bool
    """Whether the model can say which language a piece is in."""
    packs: bool
    """Whether the model takes every piece of a language at once, in the order of the
    medium, and groups them itself, instead of batches of pieces of similar length."""
    transcript_modes: tuple[str, ...]
    """The transcript styles the model writes, as its entry of the catalogue declares them;
    `verbatim` always among them."""
    clip_seconds: float
    """The longest piece of speech the model hears in one clip, as its entry of the catalogue
    declares it: the most a request may set `region_max_seconds` to."""

    def load(self) -> None:
        """Loads the weights once; later calls do nothing."""
        ...

    def identify(self, pieces: list[np.ndarray], candidates: tuple[str, ...]) -> list[tuple[str, float]]:
        """The language of each piece of speech, among the candidates it knows.

        :param pieces: 16 kHz mono float32 audio, one array per piece.
        :param candidates: Languages to choose from.
        :returns: (language, probability) per piece.
        """
        ...

    def transcribe(self, pieces: list[np.ndarray], language: str, mode: TranscriptMode = "verbatim") -> list[list[Word]]:
        """The timed words of each piece.

        :param pieces: 16 kHz mono float32 audio, one array per piece, all in `language`.
        :param language: Their language.
        :param mode: The style of the transcript, one of `transcript_modes`.
        :returns: Per piece, (start, end, text) words with times in seconds from the start of the piece.
        """
        ...


class SpeechDetector(Protocol):
    """Finds where there is speech in 16 kHz mono audio."""

    def regions(self, audio: np.ndarray, max_seconds: float) -> list[tuple[int, int]]:
        """Stretches of speech, in samples, none longer than `max_seconds`.

        :param audio: The samples: float32 between -1 and 1, or 16-bit PCM, which is scaled. The
            engine gives the audio of the cache mapped from its file as 16-bit PCM, so that a
            detector that reads it piece by piece needs no memory in proportion to the medium.
        :param max_seconds: Longest region.
        :returns: (start, end) pairs, in order.
        """
        ...
