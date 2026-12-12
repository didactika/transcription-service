"""The Cohere Transcribe models, with Hugging Face transformers and PyTorch.

The weights are loaded once per engine and shared by every slot; each slot runs its batch
with its own team of threads. The language of a piece is read from the decoder: the
prompt of the model ends with the token of the language, and the scores of the language
tokens at that position say which one the piece is in.
"""

import os
import re
import threading
from pathlib import Path

import numpy as np

from ..protocols import Word


class CohereModel:
    """See the module."""

    def __init__(self, name: str, repository: str, revision: str, languages: tuple[str, ...], model_dir: Path, threads: int) -> None:
        """
        :param name: Name in the catalogue.
        :param repository: Hugging Face repository.
        :param revision: Exact revision, so that every deployment runs the same weights.
        :param languages: Languages the model transcribes.
        :param model_dir: Where the weights are kept.
        :param threads: Threads of PyTorch per call.
        """
        self.name = name
        self.repository = repository
        self.revision = revision
        self.languages = languages
        self.model_dir = model_dir
        self.threads = threads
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
            from huggingface_hub import snapshot_download
            from transformers import AutoModelForSpeechSeq2Seq, AutoProcessor

            torch.set_num_threads(self.threads)
            folder = self.model_dir / self.name
            if not (folder / ".revision").exists() or (folder / ".revision").read_text().strip() != self.revision:
                snapshot_download(self.repository, revision=self.revision, local_dir=folder)
                (folder / ".revision").write_text(self.revision)
            processor = AutoProcessor.from_pretrained(folder, trust_remote_code=True)
            model = AutoModelForSpeechSeq2Seq.from_pretrained(folder, trust_remote_code=True).eval()
            tokens = [(code, processor.tokenizer.convert_tokens_to_ids(f"<|{code}|>")) for code in self.languages]
            self._bundle = (torch, processor, model, dict(tokens))

    def identify(self, pieces: list[np.ndarray], candidates: tuple[str, ...]) -> list[tuple[str, float]]:
        """See :class:`SpeechModel`."""
        self.load()
        torch, processor, model, tokens = self._bundle
        codes = [code for code in candidates if code in tokens] or list(tokens)
        ids = [tokens[code] for code in codes]
        with torch.inference_mode():
            inputs = processor.apply_transcription_request(pieces, language=None).to(model.device, dtype=model.dtype)
            logits = model(input_features=inputs["input_features"], attention_mask=inputs["attention_mask"],
                           decoder_input_ids=inputs["decoder_input_ids"][:, :-1]).logits[:, -1, :]
            probabilities = torch.softmax(logits[:, ids].float(), dim=-1)
        return [(codes[int(row.argmax())], float(row.max())) for row in probabilities]

    def transcribe(self, pieces: list[np.ndarray], language: str) -> list[list[Word]]:
        """See :class:`SpeechModel`."""
        self.load()
        torch, processor, model, _tokens = self._bundle
        with torch.inference_mode():
            inputs = processor.apply_transcription_request(pieces, language=language).to(model.device, dtype=model.dtype)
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


def spread(text: str, seconds: float) -> list[Word]:
    """Words without timings, spread over the piece by their length.

    :param text: The text of the piece.
    :param seconds: Its length.
    :returns: The words.
    """
    tokens = (text or "").split()
    total = sum(len(token) + 1 for token in tokens) or 1
    words, position = [], 0
    for token in tokens:
        start = seconds * position / total
        position += len(token) + 1
        words.append((start, seconds * position / total, token))
    return words


def clean(words: list[Word]) -> list[Word]:
    """Collapses runs of dots and drops the full stop the model adds where a piece ends in
    the middle of a sentence.

    :param words: The words of a piece.
    :returns: The cleaned words.
    """
    cleaned = [(start, end, re.sub(r"\.{3,}", "...", text)) for start, end, text in words if text]
    result = []
    for index, (start, end, text) in enumerate(cleaned):
        following = cleaned[index + 1] if index + 1 < len(cleaned) else None
        if following and text.endswith(".") and following[2][:1].islower() and following[0] - end < 1.5:
            text = text.rstrip(".")
        if text:
            result.append((start, end, text))
    return result
