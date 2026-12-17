"""Repetition loops: how they are found, and what the engine does with a piece that loops."""

from pathlib import Path

import numpy as np
import pytest

from speech_engine.cache import CachedMedia
from speech_engine.capacity import work_out
from speech_engine.catalogue import Catalogue
from speech_engine.config import EngineConfig
from speech_engine.engine import SpeechEngine
from speech_engine.loops import find_loops, normalise, without
from speech_engine.regions import EnergyDetector

SAMPLE_RATE = 16000


def timed(text: str, step: float = 0.3) -> list[tuple[float, float, str]]:
    """Words of a text, one every `step` seconds."""
    return [(index * step, index * step + step * 0.8, word) for index, word in enumerate(text.split())]


def test_a_word_repeated_twenty_times_is_a_loop():
    words = timed("y luego " + "bed " * 20 + "y seguimos")
    assert find_loops(words, 10) == [(2, 22)]
    assert [word[2] for word in without(words, find_loops(words, 10))] == ["y", "luego", "y", "seguimos"]


def test_a_word_said_eight_times_in_real_speech_is_not_a_loop():
    words = timed("a las decisiones de bla bla bla bla bla bla bla bla.")
    assert find_loops(words, 10) == []


def test_a_short_phrase_repeated_is_a_loop():
    words = timed("vamos a ver " + "el ejemplo " * 12 + "final")
    assert find_loops(words, 10) == [(3, 27)]
    words = timed("primero " + "uno dos tres cuatro " * 10 + "fin")
    assert find_loops(words, 10) == [(1, 41)]


def test_case_accents_and_punctuation_do_not_hide_a_loop():
    assert normalise("Está,") == normalise("esta") == "esta"
    words = timed(" ".join(["está", "Está,", "esta.", "ESTÁ"] * 3) + " aquí")
    assert find_loops(words, 10) == [(0, 12)]
    assert find_loops(timed("qué " * 9 + "bien"), 10) == []


def test_a_group_longer_than_four_words_or_too_few_repetitions_is_no_loop():
    assert find_loops(timed("uno dos tres cuatro cinco " * 10), 10) == []
    assert find_loops(timed("bed " * 20), 0) == []
    assert find_loops(timed("bed " * 20), 21) == []


class LoopingModel:
    """A model that loops on pieces longer than ten seconds; on shorter ones it writes plain
    words, or the same loop when `again_loops` is set."""

    name = "loopy"
    languages = ("es",)
    identifies = False
    packs = False
    transcript_modes = ("verbatim", "clean")
    clip_seconds = 35.0

    def __init__(self, again_loops: bool) -> None:
        self.again_loops = again_loops
        self.calls: list[float] = []
        self.modes: list[str] = []

    def load(self) -> None:
        """Nothing to load."""

    def identify(self, pieces, candidates):
        return [("es", 1.0) for _piece in pieces]

    def transcribe(self, pieces, language, mode="verbatim"):
        self.modes.append(mode)
        results = []
        for piece in pieces:
            seconds = len(piece) / SAMPLE_RATE
            self.calls.append(seconds)
            if seconds > 10 or self.again_loops:
                words = [(0.0, 0.5, "hola"), (0.5, 1.0, "a"), (1.0, 1.5, "todos")]
                words += [(2.0 + index * 0.25, 2.2 + index * 0.25, "bed") for index in range(30)]
                words += [(9.5, 9.9, "fin")] if seconds > 10 else []
            else:
                words = [(0.0, 0.4, f"parte{len(self.calls)}"), (0.5, 0.9, "bien")]
            results.append(words)
        return results


def make_engine(tmp_path: Path, model: LoopingModel) -> tuple[SpeechEngine, str]:
    config = EngineConfig(port=0, token="t" * 40, cache_dir=tmp_path / "cache", model="fake")
    plan = work_out(cores=2, memory=8 * 1024**3, share=0.8, slots=1, threads=1, batch=4, downloads=1)
    engine = SpeechEngine(config, plan, Catalogue(model, model, {model.name: model}, {}), EnergyDetector())
    media_id, path = engine.cache.new_path()
    path.write_bytes(np.zeros(30 * SAMPLE_RATE, dtype="<i2").tobytes())
    engine.cache.add(CachedMedia(media_id, path, 30.0))
    return engine, media_id


def test_a_loop_that_does_not_come_back_once_the_piece_is_split_is_recovered(tmp_path: Path):
    model = LoopingModel(again_loops=False)
    engine, media_id = make_engine(tmp_path, model)
    answer = engine.transcribe(media_id, [{"start_ms": 5000, "end_ms": 17000, "language": "es"}])
    assert model.calls == [12.0, 2.0, 10.0]
    assert answer["review"] == []
    assert [(word["start_ms"], word["text"]) for word in answer["words"]] == [(5000, "parte2"), (5500, "bien"), (7000, "parte3"), (7500, "bien")]
    assert (engine.counters.loops_found, engine.counters.loops_recovered, engine.counters.loops_cut) == (1, 1, 0)


def test_a_loop_that_comes_back_is_left_out_and_its_stretch_is_given_for_review(tmp_path: Path):
    model = LoopingModel(again_loops=True)
    engine, media_id = make_engine(tmp_path, model)
    answer = engine.transcribe(media_id, [{"start_ms": 5000, "end_ms": 17000, "language": "es"}])
    assert [word["text"] for word in answer["words"]] == ["hola", "a", "todos", "fin"]
    assert answer["review"] == [{"start_ms": 7000, "end_ms": 14450, "reason": "repetition"}]
    assert (engine.counters.loops_found, engine.counters.loops_recovered, engine.counters.loops_cut) == (1, 0, 1)


def test_a_piece_without_loops_is_decoded_once(tmp_path: Path):
    config = EngineConfig(port=0, token="t" * 40, cache_dir=tmp_path / "cache", model="fake")
    plan = work_out(cores=2, memory=8 * 1024**3, share=0.8, slots=1, threads=1, batch=4, downloads=1)
    engine = SpeechEngine(config, plan, Catalogue.load("", tmp_path, 1, use_fake=True), EnergyDetector())
    media_id, path = engine.cache.new_path()
    path.write_bytes(np.zeros(5 * SAMPLE_RATE, dtype="<i2").tobytes())
    engine.cache.add(CachedMedia(media_id, path, 5.0))
    answer = engine.transcribe(media_id, [{"start_ms": 0, "end_ms": 3000, "language": "es"}])
    assert [word["text"] for word in answer["words"]] == ["es0", "es1", "es2"] and answer["review"] == []
    assert engine.counters.loops_found == 0


def test_the_threshold_is_read_from_the_environment(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("ENGINE_TOKEN", "t" * 40)
    assert EngineConfig.from_environment().loop_repeats == 10
    monkeypatch.setenv("ENGINE_LOOP_REPEATS", "0")
    assert EngineConfig.from_environment().loop_repeats == 0
    monkeypatch.setenv("ENGINE_LOOP_REPEATS", "1")
    with pytest.raises(ValueError, match="ENGINE_LOOP_REPEATS"):
        EngineConfig.from_environment()


@pytest.mark.parametrize("mode", ["verbatim", "clean"])
def test_a_loop_is_decoded_again_in_the_style_of_the_transcript(tmp_path: Path, mode: str):
    model = LoopingModel(again_loops=False)
    engine, media_id = make_engine(tmp_path, model)
    answer = engine.transcribe(media_id, [{"start_ms": 5000, "end_ms": 17000, "language": "es"}], transcript_mode=mode)
    assert model.calls == [12.0, 2.0, 10.0] and model.modes == [mode] * 3
    assert answer["review"] == [] and engine.counters.loops_recovered == 1


def test_a_loop_that_comes_back_in_a_clean_transcript_is_still_left_out_for_review(tmp_path: Path):
    model = LoopingModel(again_loops=True)
    engine, media_id = make_engine(tmp_path, model)
    answer = engine.transcribe(media_id, [{"start_ms": 5000, "end_ms": 17000, "language": "es"}], transcript_mode="clean")
    assert [word["text"] for word in answer["words"]] == ["hola", "a", "todos", "fin"]
    assert answer["review"] == [{"start_ms": 7000, "end_ms": 14450, "reason": "repetition"}]
