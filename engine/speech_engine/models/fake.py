"""A model that answers without weights, for tests and for trying the service.

It takes loud pieces for the first candidate language and quiet ones for the second, and
writes one word per second, so that tests can build media with known languages and
known words out of plain tones.
"""

import numpy as np

from ..protocols import Word


class FakeModel:
    """See the module."""

    identifies = True
    packs = False

    def __init__(self, name: str = "fake", languages: tuple[str, ...] = ("en", "es", "fr", "pt", "it")) -> None:
        """
        :param name: Name in the catalogue.
        :param languages: Languages it claims.
        """
        self.name = name
        self.languages = languages
        self.loaded = False

    def load(self) -> None:
        """Nothing to load."""
        self.loaded = True

    def identify(self, pieces: list[np.ndarray], candidates: tuple[str, ...]) -> list[tuple[str, float]]:
        """Loud pieces are the first candidate, quiet ones the second."""
        first = candidates[0] if candidates else self.languages[0]
        second = candidates[1] if len(candidates) > 1 else first
        answers = []
        for piece in pieces:
            loudness = float(np.sqrt(np.mean(piece**2))) if len(piece) else 0.0
            answers.append((first, 0.95) if loudness >= 0.2 else (second, 0.9))
        return answers

    def transcribe(self, pieces: list[np.ndarray], language: str) -> list[list[Word]]:
        """One word per started second of each piece, named after its language."""
        results = []
        for piece in pieces:
            seconds = max(1, int(len(piece) / 16000))
            results.append([(float(index), float(index) + 0.8, f"{language}{index}") for index in range(seconds)])
        return results
