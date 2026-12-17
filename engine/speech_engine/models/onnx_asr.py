"""The NVIDIA Parakeet and Canary models, exported to ONNX and run by ONNX Runtime.

Parakeet-TDT writes whatever language it hears among the ones it knows without being told
which; Canary must be told. Neither says which language a piece is in, so an engine whose
main model is one of them names another model to identify the languages (see the
catalogue). Both time every token, and the words are put together from them.
"""

import threading
from pathlib import Path

import numpy as np

from ..protocols import TranscriptMode, Word
from .weights import fetch
from .words import clean, from_tokens, spread

SAMPLE_RATE = 16000


class OnnxAsrModel:
    """See the module."""

    identifies = False
    packs = False
    transcript_modes: tuple[str, ...] = ("verbatim",)
    clip_seconds = 30.0

    def __init__(self, name: str, repository: str, revision: str, languages: tuple[str, ...], model_dir: Path, threads: int,
                 model: str, quantization: str | None = None, takes_language: bool = False) -> None:
        """
        :param name: Name in the catalogue.
        :param repository: Hugging Face repository of the ONNX export.
        :param revision: Exact revision.
        :param languages: Languages the model transcribes.
        :param model_dir: Where the weights are kept.
        :param threads: Threads per call. The slots share one session, whose team of threads
            the calls running at once share with their own threads: never more than one team
            of `threads` per slot. Its threads sleep while they wait instead of spinning, as
            the OpenMP threads of the other runtimes do.
        :param model: Name of the model for onnx-asr (`nemo-parakeet-tdt-0.6b-v3`, `nemo-canary-1b-v2`).
        :param quantization: `int8` for the quantized files, or None for full precision.
        :param takes_language: Whether the model must be told the language (Canary).
        """
        self.name = name
        self.repository = repository
        self.revision = revision
        self.languages = languages
        self.model_dir = model_dir
        self.threads = threads
        self.model = model
        self.quantization = quantization
        self.takes_language = takes_language
        self._lock = threading.Lock()
        self._bundle = None

    def load(self) -> None:
        """Loads the weights from `model_dir`, fetching them when they are not there yet."""
        with self._lock:
            if self._bundle is not None:
                return
            import onnx_asr
            import onnxruntime

            wanted = [f"*.{self.quantization}.onnx"] if self.quantization else ["*-model.onnx", "*-model.onnx.data"]
            folder = fetch(self.repository, self.revision, self.model_dir / self.name, [*wanted, "*.json", "*.txt"])
            options = onnxruntime.SessionOptions()
            options.intra_op_num_threads, options.inter_op_num_threads = self.threads, 1
            options.execution_mode = onnxruntime.ExecutionMode.ORT_SEQUENTIAL
            options.add_session_config_entry("session.intra_op.allow_spinning", "0")
            loaded = onnx_asr.load_model(self.model, str(folder), quantization=self.quantization, sess_options=options, providers=["CPUExecutionProvider"])
            self._bundle = loaded.with_timestamps()

    def identify(self, pieces: list[np.ndarray], candidates: tuple[str, ...]) -> list[tuple[str, float]]:
        """These models do not say which language they hear."""
        raise NotImplementedError(f"{self.name} does not identify languages")

    def transcribe(self, pieces: list[np.ndarray], language: str, mode: TranscriptMode = "verbatim") -> list[list[Word]]:
        """See :class:`..protocols.SpeechModel`. The model has no other style than `verbatim`."""
        if mode != "verbatim":
            raise ValueError(f"{self.name} writes verbatim transcripts only, not {mode}")
        self.load()
        options = {"language": language} if self.takes_language else {}
        found = self._bundle.recognize([piece.astype("float32") for piece in pieces], sample_rate=SAMPLE_RATE, **options)
        results = []
        for piece, result in zip(pieces, found):
            seconds = len(piece) / SAMPLE_RATE
            tokens, starts = getattr(result, "tokens", None), getattr(result, "timestamps", None)
            words = from_tokens(list(tokens), list(starts), seconds) if tokens and starts else spread(getattr(result, "text", "") or "", seconds)
            results.append(clean(words))
        return results
