"""The adapters, with the libraries that run the models replaced by doubles: what is tested
is what each adapter does with the answers, not the models."""

import sys
import types
from pathlib import Path

import numpy as np
import pytest

from speech_engine.models import weights
from speech_engine.models.words import clean, from_tokens, spread

SAMPLE_RATE = 16000


def seconds(length: float) -> np.ndarray:
    return np.zeros(int(length * SAMPLE_RATE), dtype="float32")


@pytest.fixture()
def model_dir(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    """A model folder where every model is already fetched."""
    monkeypatch.setattr(weights, "fetch", lambda repository, revision, folder, patterns=None: folder)
    return tmp_path


def test_weights_already_at_their_revision_are_not_fetched_again(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    calls = []
    hub = types.ModuleType("huggingface_hub")
    hub.snapshot_download = lambda repository, revision, local_dir, allow_patterns: calls.append((repository, revision, allow_patterns)) or Path(local_dir).mkdir(parents=True, exist_ok=True)
    monkeypatch.setitem(sys.modules, "huggingface_hub", hub)
    folder = tmp_path / "model"
    weights.fetch("example/model", "a" * 40, folder, ["*.onnx"])
    weights.fetch("example/model", "a" * 40, folder, ["*.onnx"])
    assert calls == [("example/model", "a" * 40, ["*.onnx"])]
    weights.fetch("example/model", "b" * 40, folder)
    assert len(calls) == 2 and (folder / ".revision").read_text() == "b" * 40


def test_words_are_built_from_timed_tokens():
    words = from_tokens([" Hel", "lo", " wor", "ld", "."], [0.0, 0.2, 1.0, 1.3, 1.5], 3.0)
    assert words == [(0.0, 1.0, "Hello"), (1.0, 2.2, "world.")]
    assert from_tokens(["▁uno", "▁dos"], [0.5, 0.9], 2.0) == [(0.5, 0.9, "uno"), (0.9, 2.0, "dos")]


def test_text_without_timings_is_spread_and_a_stray_full_stop_is_dropped():
    assert [word[2] for word in spread("one two three", 3.0)] == ["one", "two", "three"]
    assert spread("one two", 3.0)[-1][1] == pytest.approx(3.0)
    assert clean([(0.0, 0.5, "end."), (0.6, 1.0, "of"), (1.1, 1.5, "it....")]) == [(0.0, 0.5, "end"), (0.6, 1.0, "of"), (1.1, 1.5, "it...")]


def test_whisper_decodes_a_batch_together_and_gives_each_piece_its_words(model_dir: Path, monkeypatch: pytest.MonkeyPatch):
    seen = {}

    class Runtime:
        def __init__(self, path, device, compute_type, cpu_threads, num_workers):
            seen["loaded"] = (Path(path).name, device, compute_type, cpu_threads, num_workers)
            self.model = self

        def feature_extractor(self, piece):
            return np.zeros((80, len(piece) // 160), dtype=np.float32)

        def encode(self, features):
            seen["heard"] = features.shape
            return features

        def detect_language(self, encoded):
            return [[("<|en|>", 0.5), ("<|es|>", 0.3), ("<|fr|>", 0.2)] for _ in encoded]

    class Pipeline:
        def __init__(self, model):
            pass

        def transcribe(self, audio, **options):
            seen["options"] = options
            seen["samples"] = len(audio)
            word = lambda start, end, text: types.SimpleNamespace(start=start, end=end, word=text)
            return iter([
                types.SimpleNamespace(words=[word(0.2, 0.6, " hola"), word(0.7, 1.9, " mundo")]),
                types.SimpleNamespace(words=[word(2.1, 2.5, " adiós"), word(2.6, 2.9, " ")]),
            ]), None

    library = types.ModuleType("faster_whisper")
    library.WhisperModel, library.BatchedInferencePipeline = Runtime, Pipeline
    monkeypatch.setitem(sys.modules, "faster_whisper", library)
    from speech_engine.models import whisper

    monkeypatch.setattr(whisper, "fetch", weights.fetch)
    model = whisper.WhisperModel("whisper-small", "example/small", "a" * 40, ("en", "es", "fr"), model_dir, threads=3, slots=2, compute_type="int8", beam_size=1)
    results = model.transcribe([seconds(2), seconds(1)], "es")
    assert seen["loaded"] == ("whisper-small", "cpu", "int8", 3, 2)
    assert seen["samples"] == 3 * SAMPLE_RATE
    assert seen["options"]["clip_timestamps"] == [{"start": 0.0, "end": 3.0}]
    assert seen["options"]["language"] == "es" and seen["options"]["beam_size"] == 1 and seen["options"]["batch_size"] == 1
    assert seen["options"]["vad_filter"] is False and seen["options"]["word_timestamps"] is True and seen["options"]["without_timestamps"] is False
    assert results[0] == [(0.2, 0.6, "hola"), (0.7, 1.9, "mundo")]
    assert results[1] == [(pytest.approx(0.1), pytest.approx(0.5), "adiós")]
    assert model.packs is True
    assert model.identify([seconds(1), seconds(0), seconds(12)], ("es", "fr")) == [("es", pytest.approx(0.6)), ("es", 0.0), ("es", pytest.approx(0.6))]
    assert seen["heard"] == (2, 80, 1200)
    assert model.identify([seconds(1)], ())[0][0] == "en"
    assert seen["heard"] == (1, 80, 1000)


def test_whisper_packs_neighbouring_pieces_into_clips_of_thirty_seconds(model_dir: Path, monkeypatch: pytest.MonkeyPatch):
    seen = {}

    class Runtime:
        def __init__(self, *_arguments, **_options):
            pass

    class Pipeline:
        def __init__(self, model):
            pass

        def transcribe(self, audio, **options):
            seen["options"] = options
            word = lambda start, end, text: types.SimpleNamespace(start=start, end=end, word=text)
            return iter([types.SimpleNamespace(words=[word(1.0, 1.4, " uno"), word(20.5, 21.0, " dos"), word(45.0, 45.5, " tres"), word(69.0, 69.4, " cuatro")])]), None

    library = types.ModuleType("faster_whisper")
    library.WhisperModel, library.BatchedInferencePipeline = Runtime, Pipeline
    monkeypatch.setitem(sys.modules, "faster_whisper", library)
    from speech_engine.models import whisper

    monkeypatch.setattr(whisper, "fetch", weights.fetch)
    model = whisper.WhisperModel("whisper-small", "example/small", "a" * 40, ("es",), model_dir, threads=4, slots=1, batch_size=2)
    results = model.transcribe([seconds(10), seconds(12), seconds(0), seconds(15), seconds(40)], "es")
    assert seen["options"]["clip_timestamps"] == [{"start": 0.0, "end": 22.0}, {"start": 22.0, "end": 37.0}, {"start": 37.0, "end": 67.0}, {"start": 67.0, "end": 77.0}]
    assert seen["options"]["batch_size"] == 2
    assert results == [[(1.0, 1.4, "uno")], [(pytest.approx(10.5), pytest.approx(11.0), "dos")], [], [], [(pytest.approx(8.0), pytest.approx(8.5), "tres"), (pytest.approx(32.0), pytest.approx(32.4), "cuatro")]]


def test_parakeet_and_canary_time_their_tokens_without_spinning_threads_and_only_canary_is_told_the_language(model_dir: Path, monkeypatch: pytest.MonkeyPatch):
    seen = {}

    class Loaded:
        def with_timestamps(self):
            return self

        def recognize(self, pieces, sample_rate, **options):
            seen["options"] = options
            return [types.SimpleNamespace(text="hola mundo", tokens=[" ho", "la", " mundo"], timestamps=[0.1, 0.3, 0.8]),
                    types.SimpleNamespace(text="sin tiempos", tokens=None, timestamps=None)]

    def load_model(model, path, quantization, sess_options, providers):
        seen["loaded"] = (model, Path(path).name, quantization, sess_options.intra_op_num_threads, providers)
        seen["teams"] = (sess_options.inter_op_num_threads, sess_options.execution_mode)
        seen["config"] = dict(sess_options.config)
        return Loaded()

    library = types.ModuleType("onnx_asr")
    library.load_model = load_model
    runtime = types.ModuleType("onnxruntime")
    class SessionOptions:
        def __init__(self) -> None:
            self.intra_op_num_threads = self.inter_op_num_threads = 0
            self.execution_mode = None
            self.config: dict[str, str] = {}

        def add_session_config_entry(self, key: str, value: str) -> None:
            self.config[key] = value

    runtime.SessionOptions = SessionOptions
    runtime.ExecutionMode = types.SimpleNamespace(ORT_SEQUENTIAL="sequential")
    monkeypatch.setitem(sys.modules, "onnx_asr", library)
    monkeypatch.setitem(sys.modules, "onnxruntime", runtime)
    from speech_engine.models import onnx_asr

    monkeypatch.setattr(onnx_asr, "fetch", weights.fetch)
    parakeet = onnx_asr.OnnxAsrModel("parakeet", "example/parakeet", "a" * 40, ("es",), model_dir, 4, "nemo-parakeet-tdt-0.6b-v3", "int8")
    results = parakeet.transcribe([seconds(2), seconds(2)], "es")
    assert seen["loaded"] == ("nemo-parakeet-tdt-0.6b-v3", "parakeet", "int8", 4, ["CPUExecutionProvider"])
    assert seen["options"] == {} and seen["teams"] == (1, "sequential")
    assert seen["config"] == {"session.intra_op.allow_spinning": "0"}
    assert results[0] == [(0.1, 0.8, "hola"), (0.8, 2.0, "mundo")]
    assert [word[2] for word in results[1]] == ["sin", "tiempos"]
    canary = onnx_asr.OnnxAsrModel("canary", "example/canary", "a" * 40, ("es",), model_dir, 4, "nemo-canary-1b-v2", "int8", takes_language=True)
    canary.transcribe([seconds(1), seconds(1)], "es")
    assert seen["options"] == {"language": "es"}
    assert parakeet.identifies is False
    with pytest.raises(NotImplementedError):
        parakeet.identify([seconds(1)], ("es",))


def test_a_prompted_model_is_told_the_language_by_its_name_and_its_words_are_spread(model_dir: Path, monkeypatch: pytest.MonkeyPatch):
    seen = {}

    class Inputs(dict):
        def to(self, device, dtype):
            return self

    class Processor:
        @classmethod
        def from_pretrained(cls, folder):
            seen["processor"] = Path(folder).name
            return cls()

        def apply_transcription_request(self, audio, language, sampling_rate):
            seen["asked"] = (len(audio), language, sampling_rate)
            return Inputs(input_ids=np.zeros((len(audio), 3), dtype="int64"))

        def decode(self, generated, return_format):
            seen["decoded"] = (generated.shape, return_format)
            return ["hola a todos", ""]

    class Model:
        device, dtype = "cpu", "float32"

        @classmethod
        def from_pretrained(cls, folder, dtype):
            seen["dtype"] = dtype
            return cls()

        def eval(self):
            return self

        def generate(self, input_ids, max_new_tokens, do_sample):
            seen["generation"] = (max_new_tokens, do_sample)
            return np.zeros((input_ids.shape[0], 8), dtype="int64")

    class Quiet:
        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

    torch = types.ModuleType("torch")
    torch.set_num_threads = lambda threads: seen.setdefault("threads", threads)
    torch.get_num_threads = lambda: 30
    torch.set_num_interop_threads = lambda threads: seen.setdefault("interop", threads)
    torch.float32 = "float32"
    torch.inference_mode = Quiet
    transformers = types.ModuleType("transformers")
    transformers.AutoProcessor = Processor
    transformers.AutoModelForMultimodalLM = Model
    monkeypatch.setitem(sys.modules, "torch", torch)
    monkeypatch.setitem(sys.modules, "transformers", transformers)
    from speech_engine.models import prompted

    monkeypatch.setattr(prompted, "fetch", weights.fetch)
    model = prompted.PromptedModel("rumble", "example/rumble", "a" * 40, ("es", "en"), model_dir, 6)
    results = model.transcribe([seconds(3), seconds(1)], "es")
    assert (seen["processor"], seen["threads"], seen["interop"], seen["dtype"]) == ("rumble", 6, 1, "float32")
    assert seen["asked"] == (2, "Spanish", 16000) and seen["generation"] == (400, False)
    assert seen["decoded"] == ((2, 5), "transcription_only")
    assert [word[2] for word in results[0]] == ["hola", "a", "todos"] and results[0][-1][1] == pytest.approx(3.0)
    assert results[1] == [] and model.identifies is False
    with pytest.raises(NotImplementedError):
        model.identify([seconds(1)], ("es",))


def test_cohere_asks_its_processor_for_the_style_of_the_transcript():
    from speech_engine.models.cohere import CohereModel

    seen = []

    class Inputs(dict):
        def to(self, device, dtype):
            return self

    class Processor:
        def apply_transcription_request(self, pieces, language, transcript_mode):
            seen.append((len(pieces), language, transcript_mode))
            return Inputs(attention_mask=None, audio_chunk_index=[(index, None) for index in range(len(pieces))])

        def decode(self, sequences, skip_special_tokens):
            return ["hola a todos" for _ in sequences]

        def align_word_timestamps(self, texts, logits, mask, language, audio_chunk_index):
            return [{"chunks": [{"text": "hola", "timestamp": (0.0, 0.4)}, {"text": "todos", "timestamp": (0.5, 0.9)}]} for _ in texts]

    class Outputs:
        sequences = [0, 1]
        alignment_logits = None

    class Model:
        device, dtype = "cpu", "float32"

        def generate(self, **inputs):
            assert inputs["return_alignment_logits"] is True
            return Outputs()

    class Quiet:
        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

    torch = types.SimpleNamespace(get_num_threads=lambda: 1, set_num_threads=lambda threads: None, inference_mode=Quiet)
    model = CohereModel("cohere-transcribe-2.0-nano", "example/cohere", "1" * 40, ("es",), Path("."), threads=2)
    model._bundle = (torch, Processor(), Model(), {"es": 1})
    assert model.transcribe([seconds(1), seconds(1)], "es") == [[(0.0, 0.4, "hola"), (0.5, 0.9, "todos")]] * 2
    model.transcribe([seconds(1)], "es", "clean")
    assert seen == [(2, "es", "verbatim"), (1, "es", "clean")]


@pytest.mark.parametrize("adapter", ["whisper", "onnx_asr", "prompted"])
def test_a_model_without_a_clean_style_never_writes_verbatim_in_its_place(adapter: str):
    from speech_engine.models.onnx_asr import OnnxAsrModel
    from speech_engine.models.prompted import PromptedModel
    from speech_engine.models.whisper import WhisperModel

    kind = {"whisper": WhisperModel, "onnx_asr": OnnxAsrModel, "prompted": PromptedModel}[adapter]
    model = kind.__new__(kind)
    model.name = adapter
    with pytest.raises(ValueError, match="verbatim transcripts only"):
        model.transcribe([seconds(1)], "es", "clean")


def test_the_fake_model_leaves_out_repeated_words_in_a_clean_transcript():
    from speech_engine.models.fake import FakeModel

    model = FakeModel(script=("so", "so", "the", "plan", "plan", "works"))
    assert [text for _start, _end, text in model.transcribe([seconds(6)], "en")[0]] == ["so", "so", "the", "plan", "plan", "works"]
    assert [text for _start, _end, text in model.transcribe([seconds(6)], "en", "clean")[0]] == ["so", "the", "plan", "works"]
    assert model.modes == ["verbatim", "clean"]
