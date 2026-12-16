import numpy as np
import pytest

from speech_engine import vad
from speech_engine.regions import EnergyDetector, SileroDetector
from tests.conftest import SAMPLE_RATE, silence, tone


def whole_medium_probabilities(audio: np.ndarray, batch: int) -> np.ndarray:
    """The scoring as it was before it read the audio in chunks: the whole medium padded,
    cut into windows and scored `batch` windows per call."""
    model = vad.get_model()
    padded = np.pad(audio, (0, vad.WINDOW_SAMPLES - audio.shape[0] % vad.WINDOW_SAMPLES))
    windows = padded.reshape(-1, vad.WINDOW_SAMPLES)
    context = windows[..., -vad.CONTEXT_SAMPLES:]
    context[-1] = 0
    context = np.roll(context, 1, 0)
    windows = np.concatenate([context, windows], 1)
    state_h = np.zeros((1, 1, 128), dtype="float32")
    state_c = np.zeros((1, 1, 128), dtype="float32")
    outputs = []
    for index in range(0, windows.shape[0], batch):
        output, state_h, state_c = model.session.run(None, {"input": windows[index:index + batch], "h": state_h, "c": state_c})
        outputs.append(output)
    return np.concatenate(outputs, axis=0)


def speech_like(seconds: float) -> np.ndarray:
    """Tones and noise between silences, as 16-bit PCM."""
    rng = np.random.default_rng(100001)
    parts = []
    while sum(len(part) for part in parts) < seconds * SAMPLE_RATE:
        sound = tone(rng.uniform(0.5, 3), 0.4, rng.uniform(120, 400))
        parts += [sound + rng.normal(0, 0.05, len(sound)).astype("float32"), silence(rng.uniform(0.2, 1.5))]
    audio = np.concatenate(parts)[:int(seconds * SAMPLE_RATE) + 123]
    return (np.clip(audio, -1, 1) * 32767).astype("<i2")


@pytest.mark.parametrize("chunk", [7, 64, 10000])
def test_scoring_in_chunks_gives_the_probabilities_of_the_whole_medium(monkeypatch: pytest.MonkeyPatch, chunk: int):
    monkeypatch.setattr(vad, "CHUNK_WINDOWS", chunk)
    pcm = speech_like(20)
    expected = whole_medium_probabilities(pcm.astype("float32") / 32768.0, chunk)
    assert np.array_equal(vad.get_model()(pcm), expected)
    assert np.array_equal(vad.get_model()(pcm.astype("float32") / 32768.0), expected)


def test_audio_that_ends_on_a_window_boundary_gets_one_window_of_silence_more(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setattr(vad, "CHUNK_WINDOWS", 5)
    pcm = speech_like(5)[:vad.WINDOW_SAMPLES * 40]
    expected = whole_medium_probabilities(pcm.astype("float32") / 32768.0, 5)
    assert len(expected) == 41 and np.array_equal(vad.get_model()(pcm), expected)


def test_the_detectors_read_a_memory_map_of_the_cache_as_they_read_samples(tmp_path):
    pcm = speech_like(30)
    path = tmp_path / "medium.pcm"
    pcm.tofile(path)
    mapped = np.memmap(path, dtype="<i2", mode="r")
    samples = pcm.astype("float32") / 32768.0
    for detector in (SileroDetector(), EnergyDetector()):
        assert detector.regions(mapped, 28) == detector.regions(samples, 28)
