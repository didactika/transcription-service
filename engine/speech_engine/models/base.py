"""The interface every speech model implements."""

from typing import Protocol

import numpy as np

Word = tuple[float, float, str]


class SpeechModel(Protocol):
    """A speech-to-text model loaded in the engine."""

    name: str
    languages: tuple[str, ...]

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

    def transcribe(self, pieces: list[np.ndarray], language: str) -> list[list[Word]]:
        """The timed words of each piece.

        :param pieces: 16 kHz mono float32 audio, one array per piece, all in `language`.
        :param language: Their language.
        :returns: Per piece, (start, end, text) words with times in seconds from the start of the piece.
        """
        ...
