"""Speech models that are asked in words, such as Rumble 2 Flash: a language model that
hears the audio and is told "transcribe this, it is in Spanish".

They run on PyTorch through transformers. They are told the language by its English name
and answer with the text alone: they time no word, so the words of a piece are spread
over it by their length, and they are not used to identify languages, so an engine whose
main model is one of them names another model for that (see the catalogue).
"""

import os
import threading
from pathlib import Path

import numpy as np

from ..protocols import TranscriptMode, Word
from .threads import single_inter_op, use_threads
from .weights import fetch
from .words import clean, spread

SAMPLE_RATE = 16000
MAX_NEW_TOKENS = 400

LANGUAGE_NAMES = {
    "af": "Afrikaans", "ar": "Arabic", "bn": "Bengali", "bs": "Bosnian", "ca": "Catalan", "ceb": "Cebuano", "cs": "Czech", "da": "Danish",
    "de": "German", "el": "Greek", "en": "English", "es": "Spanish", "eu": "Basque", "fa": "Persian", "fi": "Finnish", "fil": "Filipino",
    "fr": "French", "hi": "Hindi", "hr": "Croatian", "hu": "Hungarian", "id": "Indonesian", "is": "Icelandic", "it": "Italian",
    "ja": "Japanese", "ko": "Korean", "lt": "Lithuanian", "lv": "Latvian", "mk": "Macedonian", "ms": "Malay", "mt": "Maltese",
    "nb": "Norwegian", "nl": "Dutch", "pl": "Polish", "pt": "Portuguese", "ro": "Romanian", "ru": "Russian", "sq": "Albanian",
    "sr": "Serbian", "sv": "Swedish", "th": "Thai", "tr": "Turkish", "uk": "Ukrainian", "vi": "Vietnamese", "yue": "Cantonese",
    "zh": "Chinese",
}


class PromptedModel:
    """See the module."""

    identifies = False
    packs = False
    transcript_modes: tuple[str, ...] = ("verbatim",)
    clip_seconds = 30.0

    def __init__(self, name: str, repository: str, revision: str, languages: tuple[str, ...], model_dir: Path, threads: int,
                 names: dict[str, str] | None = None) -> None:
        """
        :param name: Name in the catalogue.
        :param repository: Hugging Face repository.
        :param revision: Exact revision.
        :param languages: Languages the model transcribes.
        :param model_dir: Where the weights are kept.
        :param threads: Threads of PyTorch per call.
        :param names: Language code to the English name the model is told, for codes not in the built-in table.
        """
        self.name = name
        self.repository = repository
        self.revision = revision
        self.languages = languages
        self.model_dir = model_dir
        self.threads = threads
        self.names = {**LANGUAGE_NAMES, **(names or {})}
        self._lock = threading.Lock()
        self._bundle = None

    def load(self) -> None:
        """Loads the weights from `model_dir`, fetching them when they are not there yet."""
        with self._lock:
            if self._bundle is not None:
                return
            os.environ.setdefault("ONEDNN_PRIMITIVE_CACHE_CAPACITY", "16")
            import torch
            from transformers import AutoModelForMultimodalLM, AutoProcessor

            single_inter_op(torch)
            use_threads(torch, self.threads)
            folder = fetch(self.repository, self.revision, self.model_dir / self.name)
            processor = AutoProcessor.from_pretrained(folder)
            model = AutoModelForMultimodalLM.from_pretrained(folder, dtype=torch.float32).eval()
            self._bundle = (torch, processor, model)

    def identify(self, pieces: list[np.ndarray], candidates: tuple[str, ...]) -> list[tuple[str, float]]:
        """These models are not used to identify languages."""
        raise NotImplementedError(f"{self.name} does not identify languages")

    def transcribe(self, pieces: list[np.ndarray], language: str, mode: TranscriptMode = "verbatim") -> list[list[Word]]:
        """See :class:`..protocols.SpeechModel`. The model has no other style than `verbatim`."""
        if mode != "verbatim":
            raise ValueError(f"{self.name} writes verbatim transcripts only, not {mode}")
        self.load()
        torch, processor, model = self._bundle
        use_threads(torch, self.threads)
        with torch.inference_mode():
            inputs = processor.apply_transcription_request(audio=[piece.astype("float32") for piece in pieces],
                                                           language=self.names.get(language, language), sampling_rate=SAMPLE_RATE)
            inputs = inputs.to(model.device, dtype=model.dtype)
            output = model.generate(**inputs, max_new_tokens=MAX_NEW_TOKENS, do_sample=False)
            texts = processor.decode(output[:, inputs["input_ids"].shape[-1]:], return_format="transcription_only")
        return [clean(spread(text, len(piece) / SAMPLE_RATE)) for piece, text in zip(pieces, texts)]
