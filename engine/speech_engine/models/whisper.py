"""The Whisper models, run by faster-whisper (CTranslate2).

Any Whisper converted to CTranslate2 works: tiny, base, small, medium, large-v3,
large-v3-turbo and the distilled ones. The weights are loaded once and shared by every
slot.

Whisper hears clips of thirty seconds and fills a shorter one with silence, so a short
piece costs as much as a full clip. The adapter therefore takes every piece of a language
at once, in the order of the medium, packs neighbours into clips of up to thirty seconds
and decodes several clips together, which is what makes Whisper fast on a CPU. Whisper
writes its time marks while it decodes a clip: without them the smaller models stop
before the end of a long clip and leave sentences out. Beam 1 is the default because with
these models a wider beam skips sentences and is several times slower.

The language of a piece is the one Whisper gives the highest probability among the
candidates. The pieces of a call are heard together and without the filling, which gives
the same answers in a third of the time.
"""

import threading
from bisect import bisect_right
from pathlib import Path

import numpy as np

from ..protocols import TranscriptMode, Word
from .weights import fetch
from .words import clean

SAMPLE_RATE = 16000
CLIP_SAMPLES = 30 * SAMPLE_RATE
CLIP_FRAMES = 3000
IDENTIFY_FRAMES = 1000


class WhisperModel:
    """See the module."""

    identifies = True
    packs = True
    transcript_modes: tuple[str, ...] = ("verbatim",)
    clip_seconds = 30.0

    def __init__(self, name: str, repository: str, revision: str, languages: tuple[str, ...], model_dir: Path, threads: int, slots: int,
                 compute_type: str = "int8", beam_size: int = 1, batch_size: int = 8) -> None:
        """
        :param name: Name in the catalogue.
        :param repository: Hugging Face repository of the model converted to CTranslate2.
        :param revision: Exact revision.
        :param languages: Languages the model transcribes.
        :param model_dir: Where the weights are kept.
        :param threads: Threads per call (`intra_threads` of CTranslate2).
        :param slots: Calls that may run at once, each with a team of `threads` of its own
            (`inter_threads` of CTranslate2): the slots, plus the analysis lanes when the model
            also identifies languages, or only the lanes when that is all it does.
        :param compute_type: Precision of the weights in memory: `int8`, `int8_float32`, `float32`.
        :param beam_size: Width of the search; 1 is greedy.
        :param batch_size: Clips decoded together.
        """
        self.name = name
        self.repository = repository
        self.revision = revision
        self.languages = languages
        self.model_dir = model_dir
        self.threads = threads
        self.slots = slots
        self.compute_type = compute_type
        self.beam_size = beam_size
        self.batch_size = max(1, batch_size)
        self._lock = threading.Lock()
        self._bundle = None

    def load(self) -> None:
        """Loads the weights from `model_dir`, fetching them when they are not there yet."""
        with self._lock:
            if self._bundle is not None:
                return
            from faster_whisper import BatchedInferencePipeline
            from faster_whisper import WhisperModel as Runtime

            folder = fetch(self.repository, self.revision, self.model_dir / self.name)
            model = Runtime(str(folder), device="cpu", compute_type=self.compute_type, cpu_threads=self.threads, num_workers=max(1, self.slots))
            self._bundle = (model, BatchedInferencePipeline(model))

    def identify(self, pieces: list[np.ndarray], candidates: tuple[str, ...]) -> list[tuple[str, float]]:
        """See :class:`..protocols.SpeechModel`."""
        self.load()
        model, _pipeline = self._bundle
        wanted = [code for code in candidates if code in self.languages]
        answers = [((wanted or self.languages)[0], 0.0) for _ in pieces]
        heard = [(index, model.feature_extractor(piece)) for index, piece in enumerate(pieces) if len(piece)]
        if not heard:
            return answers
        width = min(CLIP_FRAMES, max(IDENTIFY_FRAMES, max(features.shape[-1] for _index, features in heard)))
        encoded = model.encode(np.stack([_fit(features, width) for _index, features in heard]))
        for (index, _features), scores in zip(heard, model.model.detect_language(encoded)):
            ranked = [(token[2:-2], float(score)) for token, score in scores if not wanted or token[2:-2] in wanted]
            if ranked:
                best = max(ranked, key=lambda one: one[1])
                answers[index] = (best[0], best[1] / (sum(score for _code, score in ranked) or 1.0))
        return answers

    def transcribe(self, pieces: list[np.ndarray], language: str, mode: TranscriptMode = "verbatim") -> list[list[Word]]:
        """See :class:`..protocols.SpeechModel`. The model has no other style than `verbatim`."""
        if mode != "verbatim":
            raise ValueError(f"{self.name} writes verbatim transcripts only, not {mode}")
        self.load()
        _model, pipeline = self._bundle
        offsets, clips, position = [], [], 0
        for piece in pieces:
            offsets.append(position)
            for cut in range(position, position + len(piece), CLIP_SAMPLES):
                end = min(cut + CLIP_SAMPLES, position + len(piece))
                if clips and end - clips[-1][0] <= CLIP_SAMPLES:
                    clips[-1][1] = end
                else:
                    clips.append([cut, end])
            position += len(piece)
        results: list[list[Word]] = [[] for _ in pieces]
        if not clips:
            return results
        segments, _info = pipeline.transcribe(np.concatenate(pieces), language=language, beam_size=self.beam_size, word_timestamps=True, vad_filter=False,
                                              clip_timestamps=[{"start": start / SAMPLE_RATE, "end": end / SAMPLE_RATE} for start, end in clips],
                                              batch_size=min(self.batch_size, len(clips)), condition_on_previous_text=False,
                                              without_timestamps=False)
        starts = [offset / SAMPLE_RATE for offset in offsets]
        for segment in segments:
            for word in segment.words or []:
                text = word.word.strip()
                if not text:
                    continue
                index = max(0, bisect_right(starts, (word.start + word.end) / 2) - 1)
                length = len(pieces[index]) / SAMPLE_RATE
                start = min(max(0.0, word.start - starts[index]), length)
                results[index].append((start, min(max(start, word.end - starts[index]), length), text))
        return [clean(words) for words in results]


def _fit(features: np.ndarray, width: int) -> np.ndarray:
    """Cuts or fills with silence the features of a piece to a number of frames.

    :param features: Features of a piece, frames last.
    :param width: Frames wanted.
    :returns: The features, `width` frames long.
    """
    if features.shape[-1] >= width:
        return features[..., :width]
    return np.pad(features, [(0, 0)] * (features.ndim - 1) + [(0, width - features.shape[-1])])
