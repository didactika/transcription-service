"""A model that answers without weights, for tests and for trying the service.

It takes loud pieces for the first candidate language and quiet ones for the second, and
writes one word per second, so that tests can build media with known languages and
known words out of plain tones. Given a script, it writes the words of the script instead,
spread over the piece. In `clean` mode it leaves out every word that repeats the one before
it, as a clean transcript leaves out repetitions, so that a test can tell the two styles apart.
"""

import numpy as np

from ..protocols import TranscriptMode, Word


class FakeModel:
    """See the module."""

    identifies = True
    packs = False
    transcript_modes: tuple[str, ...] = ("verbatim", "clean")
    clip_seconds = 35.0

    def __init__(self, name: str = "fake", languages: tuple[str, ...] = ("en", "es", "fr", "pt", "it"), script: tuple[str, ...] = ()) -> None:
        """
        :param name: Name in the catalogue.
        :param languages: Languages it claims.
        :param script: Words to write for every piece instead of one per second; empty for those.
        """
        self.name = name
        self.languages = languages
        self.script = script
        self.modes: list[str] = []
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

    def transcribe(self, pieces: list[np.ndarray], language: str, mode: TranscriptMode = "verbatim") -> list[list[Word]]:
        """One word per started second of each piece, named after its language, or the words of
        the script; in `clean` mode without the words that repeat the one before them. Every
        call notes its mode in `modes`."""
        self.modes.append(mode)
        results = []
        for piece in pieces:
            seconds = max(1, int(len(piece) / 16000))
            if self.script:
                step = seconds / len(self.script)
                words = [(index * step, (index + 1) * step, text) for index, text in enumerate(self.script)]
            else:
                words = [(float(index), float(index) + 0.8, f"{language}{index}") for index in range(seconds)]
            if mode == "clean":
                words = [word for index, word in enumerate(words) if index == 0 or word[2] != words[index - 1][2]]
            results.append(words)
        return results
