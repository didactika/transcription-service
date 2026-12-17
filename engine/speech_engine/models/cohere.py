"""The Cohere Transcribe models, with Hugging Face transformers and PyTorch.

The weights are loaded once per engine and shared by every slot and analysis lane; each call
runs its batch with its own team of threads: the threads of a slot to transcribe, those of an
analysis lane to identify languages. The language of a piece is read from the decoder: the
prompt of the model ends with the token of the language, and the scores of the language
tokens at that position say which one the piece is in.
"""

import os
import threading
from pathlib import Path

import numpy as np

from ..protocols import TranscriptMode, Word
from .threads import single_inter_op, use_threads
from .weights import fetch
from .words import clean, spread


class CohereModel:
    """See the module."""

    identifies = True
    packs = False
    transcript_modes: tuple[str, ...] = ("verbatim", "clean")
    clip_seconds = 35.0

    def __init__(self, name: str, repository: str, revision: str, languages: tuple[str, ...], model_dir: Path, threads: int,
                 identify_threads: int = 0) -> None:
        """
        :param name: Name in the catalogue.
        :param repository: Hugging Face repository.
        :param revision: Exact revision, so that every deployment runs the same weights.
        :param languages: Languages the model transcribes.
        :param model_dir: Where the weights are kept.
        :param threads: Threads of PyTorch per call that transcribes.
        :param identify_threads: Threads of PyTorch per call that identifies languages; 0 for `threads`.
        """
        self.name = name
        self.repository = repository
        self.revision = revision
        self.languages = languages
        self.model_dir = model_dir
        self.threads = threads
        self.identify_threads = identify_threads or threads
        self._lock = threading.Lock()
        self._bundle = None

    def load(self) -> None:
        """Loads the weights from `model_dir`, downloading them at the exact revision
        when they are not there yet."""
        with self._lock:
            if self._bundle is not None:
                return
            os.environ.setdefault("ONEDNN_PRIMITIVE_CACHE_CAPACITY", "16")
            import torch
            from transformers import AutoModelForSpeechSeq2Seq, AutoProcessor

            single_inter_op(torch)
            use_threads(torch, self.threads)
            folder = fetch(self.repository, self.revision, self.model_dir / self.name)
            processor = AutoProcessor.from_pretrained(folder)
            model = AutoModelForSpeechSeq2Seq.from_pretrained(folder, dtype=torch.float32).eval()
            tokens = [(code, processor.tokenizer.convert_tokens_to_ids(f"<|{code}|>")) for code in self.languages]
            self._bundle = (torch, processor, model, dict(tokens))

    def identify(self, pieces: list[np.ndarray], candidates: tuple[str, ...]) -> list[tuple[str, float]]:
        """See :class:`..protocols.SpeechModel`."""
        self.load()
        torch, processor, model, tokens = self._bundle
        use_threads(torch, self.identify_threads)
        codes = [code for code in candidates if code in tokens] or list(tokens)
        ids = [tokens[code] for code in codes]
        with torch.inference_mode():
            inputs = processor.apply_transcription_request(pieces, language=None).to(model.device, dtype=model.dtype)
            logits = model(input_features=inputs["input_features"], attention_mask=inputs["attention_mask"],
                           decoder_input_ids=inputs["decoder_input_ids"][:, :-1]).logits[:, -1, :]
            probabilities = torch.softmax(logits[:, ids].float(), dim=-1)
        return [(codes[int(row.argmax())], float(row.max())) for row in probabilities]

    def transcribe(self, pieces: list[np.ndarray], language: str, mode: TranscriptMode = "verbatim") -> list[list[Word]]:
        """See :class:`..protocols.SpeechModel`. The style goes to the prompt of the decoder, which
        the processor writes with `<|verbatim|>` or `<|clean|>`."""
        self.load()
        torch, processor, model, _tokens = self._bundle
        use_threads(torch, self.threads)
        with torch.inference_mode():
            inputs = processor.apply_transcription_request(pieces, language=language, transcript_mode=mode).to(model.device, dtype=model.dtype)
            outputs = model.generate(**inputs, return_alignment_logits=True)
            texts = processor.decode(outputs.sequences, skip_special_tokens=True)
            timed = processor.align_word_timestamps(texts, outputs.alignment_logits, inputs["attention_mask"],
                                                     language=language, audio_chunk_index=inputs["audio_chunk_index"])
        results = []
        for piece, text, item in zip(pieces, texts, timed):
            words = [(float(chunk["timestamp"][0]), float(chunk["timestamp"][1]), chunk["text"].strip())
                     for chunk in item.get("chunks", []) if chunk["text"].strip() and chunk["timestamp"][0] is not None]
            results.append(clean(words or spread(text, len(piece) / 16000)))
        return results
