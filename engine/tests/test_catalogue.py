import json
from pathlib import Path

import pytest

from speech_engine.capacity import work_out
from speech_engine.catalogue import Catalogue, parse_routes, select
from speech_engine.config import EngineConfig
from speech_engine.errors import EngineError
from speech_engine.library import LIBRARY


def test_the_default_engine_runs_one_model_that_also_identifies_languages():
    selection = select()
    assert selection.default == "cohere-transcribe-2.0-nano"
    assert selection.identifier == "cohere-transcribe-2.0-nano"
    assert list(selection.entries) == ["cohere-transcribe-2.0-nano"]


@pytest.mark.parametrize("name", ["whisper-tiny", "cohere-transcribe-2.0-nano"])
def test_cohere_and_whisper_tiny_identify_languages_themselves(name: str):
    selection = select(model=name)
    assert (selection.default, selection.identifier) == (name, name)
    assert list(selection.entries) == [name]


@pytest.mark.parametrize("name", ["whisper-base", "whisper-small", "whisper-medium", "whisper-large-v3", "whisper-large-v3-turbo",
                                  "parakeet-tdt-0.6b-v3", "parakeet-tdt-0.6b-v3-int8", "canary-1b-v2-int8", "rumble-2-flash"])
def test_every_other_model_gets_whisper_tiny_to_identify_languages(name: str):
    selection = select(model=name)
    assert (selection.default, selection.identifier) == (name, "whisper-tiny")
    assert list(selection.entries) == [name, "whisper-tiny"]


def test_the_model_that_identifies_languages_can_be_chosen():
    selection = select(model="parakeet-tdt-0.6b-v3", identifier="whisper-base")
    assert selection.identifier == "whisper-base"
    assert select(model="whisper-medium", identifier="whisper-medium").identifier == "whisper-medium"
    assert list(select(model="whisper-medium", identifier="whisper-medium").entries) == ["whisper-medium"]
    with pytest.raises(ValueError, match="cannot identify languages"):
        select(model="whisper-small", identifier="canary-1b-v2-int8")


def test_languages_can_be_sent_to_another_model():
    selection = select(model="parakeet-tdt-0.6b-v3-int8", routes=parse_routes("ja=whisper-large-v3-turbo, ZH = whisper-large-v3-turbo"))
    assert selection.routing == {"ja": "whisper-large-v3-turbo", "zh": "whisper-large-v3-turbo"}
    catalogue = Catalogue.build(selection, Path("."), threads=1)
    assert catalogue.model_for("ja").name == "whisper-large-v3-turbo"
    assert catalogue.model_for("es").name == "parakeet-tdt-0.6b-v3-int8"
    assert catalogue.model_for("ko") is None
    assert {"es", "ja", "zh"} <= catalogue.supported() and "ko" not in catalogue.supported()
    assert "ja" in catalogue.identifiable()


def test_the_candidates_are_those_set_or_every_language_the_engine_can_tell_apart():
    catalogue = Catalogue.build(select(), Path("."), threads=1)
    assert catalogue.candidates(("es", "en")) == ("es", "en")
    assert catalogue.candidates(()) == catalogue.identifiable()
    with pytest.raises(ValueError, match="LANGUAGE_CANDIDATES names ru, which"):
        catalogue.candidates(("es", "ru"))


def test_the_candidates_come_from_the_environment_without_repetitions(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("ENGINE_TOKEN", "t" * 40)
    assert EngineConfig.from_environment().language_candidates == ()
    monkeypatch.setenv("LANGUAGE_CANDIDATES", "ES, en,,es ")
    assert EngineConfig.from_environment().language_candidates == ("es", "en")


def test_an_unknown_name_is_refused_with_the_names_that_exist():
    with pytest.raises(ValueError, match="whisper-medium"):
        select(model="whisper-enormous")
    with pytest.raises(ValueError, match="not language=model"):
        parse_routes("ja")
    with pytest.raises(ValueError, match="The model for ja"):
        select(routes={"ja": "nothing"})


def test_a_catalogue_file_replaces_the_library_and_the_environment_wins_over_it(tmp_path: Path):
    file = tmp_path / "models.json"
    file.write_text(json.dumps({
        "default": "one",
        "models": [
            {"name": "one", "adapter": "whisper", "repository": "example/one", "revision": "1" * 40, "languages": ["en"], "memory_mb": 100, "slot_memory_mb": 50},
            {"name": "two", "adapter": "whisper", "repository": "example/two", "revision": "2" * 40, "languages": ["en", "es"], "memory_mb": 300, "slot_memory_mb": 80},
        ],
        "routing": {"es": "two"},
    }), encoding="utf-8")
    from_file = select(str(file))
    assert (from_file.default, from_file.identifier, from_file.routing) == ("one", "one", {"es": "two"})
    assert from_file.memory_bytes == 400 * 1024**2 and from_file.slot_memory_bytes == 80 * 1024**2
    overridden = select(str(file), model="two", routes={})
    assert (overridden.default, list(overridden.entries)) == ("two", ["two"])
    file.write_text(json.dumps({"default": "x", "models": [{"name": "x", "adapter": "magic", "languages": ["en"]}]}), encoding="utf-8")
    with pytest.raises(ValueError, match="Unknown adapter magic"):
        select(str(file))


def test_every_model_of_the_library_is_complete():
    for entry in LIBRARY["models"]:
        assert len(entry["revision"]) == 40 and entry["repository"].count("/") == 1
        assert entry["memory_mb"] > 0 and entry["slot_memory_mb"] > 0 and entry["languages"] == sorted(set(entry["languages"]))
        assert {"en", "es", "fr", "it", "pt"} <= set(entry["languages"])


def test_the_memory_of_the_models_picked_bounds_the_slots():
    light = select(model="whisper-tiny")
    heavy = select(model="whisper-large-v3")
    memory = 8 * 1024**3
    assert work_out(16, memory, 0.8, model_bytes=light.memory_bytes, slot_bytes=light.slot_memory_bytes).slots == 2
    assert work_out(16, memory, 0.8, model_bytes=heavy.memory_bytes, slot_bytes=heavy.slot_memory_bytes).slots == 1


def test_each_model_answers_for_the_languages_it_transcribes_here():
    selection = select(model="parakeet-tdt-0.6b-v3-int8", routes={"ja": "whisper-large-v3-turbo", "de": "whisper-large-v3-turbo"})
    shares = Catalogue.build(selection, Path("."), threads=1).shares()
    assert shares["whisper-large-v3-turbo"] == ["de", "ja"]
    assert "de" not in shares["parakeet-tdt-0.6b-v3-int8"] and "es" in shares["parakeet-tdt-0.6b-v3-int8"]
    assert shares["whisper-tiny"] == []


def test_each_model_gets_the_threads_of_what_it_does_here():
    selection = select(model="parakeet-tdt-0.6b-v3-int8", routes={"de": "whisper-large-v3-turbo"})
    assert not selection.analysis_on_slot_threads
    catalogue = Catalogue.build(selection, Path("."), threads=8, slots=2, batch=8, analysis_threads=2, lanes=1)
    assert catalogue.models["parakeet-tdt-0.6b-v3-int8"].threads == 8
    assert (catalogue.models["whisper-large-v3-turbo"].threads, catalogue.models["whisper-large-v3-turbo"].slots) == (8, 2)
    assert (catalogue.identifier.name, catalogue.identifier.threads, catalogue.identifier.slots) == ("whisper-tiny", 2, 1)


def test_the_default_model_transcribes_with_the_threads_of_a_slot_and_identifies_with_those_of_a_lane():
    selection = select()
    assert not selection.analysis_on_slot_threads
    model = Catalogue.build(selection, Path("."), threads=8, slots=2, batch=8, analysis_threads=2, lanes=1).default
    assert (model.threads, model.identify_threads) == (8, 2)


def test_a_whisper_that_transcribes_and_identifies_has_a_team_for_every_slot_and_lane():
    selection = select(model="whisper-medium", identifier="whisper-medium")
    assert selection.analysis_on_slot_threads
    model = Catalogue.build(selection, Path("."), threads=4, slots=3, batch=8, analysis_threads=4, lanes=1).default
    assert (model.threads, model.slots) == (4, 4)


def test_pytorch_threads_are_set_for_the_calling_thread_after_it_inherits_its_own():
    from speech_engine.models.threads import single_inter_op, use_threads

    class Torch:
        def __init__(self) -> None:
            self.calls: list[tuple] = []

        def get_num_threads(self) -> int:
            self.calls.append(("get",))
            return 30

        def set_num_threads(self, count: int) -> None:
            self.calls.append(("set", count))

        def set_num_interop_threads(self, count: int) -> None:
            raise RuntimeError("already started")

    torch = Torch()
    use_threads(torch, 2)
    single_inter_op(torch)
    assert torch.calls == [("get",), ("set", 2)]


def test_an_analysis_lane_is_planned_with_the_figure_of_the_model_that_identifies_languages():
    cohere = select(model="cohere-transcribe-2.0-nano")
    assert (cohere.slot_memory_bytes, cohere.analysis_memory_bytes) == (1280 * 1024**2, 768 * 1024**2)
    parakeet = select(model="parakeet-tdt-0.6b-v3-int8")
    assert parakeet.identifier == "whisper-tiny" and parakeet.analysis_memory_bytes == 256 * 1024**2
    beside = select(model="cohere-transcribe-2.0-nano", identifier="whisper-tiny")
    assert beside.analysis_memory_bytes == 256 * 1024**2
    assert work_out(20, 6 * 1024**3, 0.9, model_bytes=beside.memory_bytes, slot_bytes=beside.slot_memory_bytes,
                    analysis_bytes=beside.analysis_memory_bytes).slots == 2
    large = select(model="whisper-large-v3")
    assert large.analysis_memory_bytes == 256 * 1024**2
    medium_alone = select(model="whisper-medium", identifier="whisper-medium")
    assert medium_alone.analysis_memory_bytes == medium_alone.slot_memory_bytes


def test_only_cohere_transcribe_writes_clean_transcripts_and_each_model_declares_its_clip():
    for entry in LIBRARY["models"]:
        cohere = entry["adapter"] == "cohere"
        assert entry["transcript_modes"] == (["verbatim", "clean"] if cohere else ["verbatim"])
        assert entry["clip_seconds"] == (35 if cohere else 30)
    catalogue = Catalogue.build(select(), Path("."), threads=1)
    assert catalogue.options(["es"]) == {"transcript_mode": ["verbatim", "clean"], "region_max_seconds": {"min": 1.0, "max": 35.0}}


def test_the_options_of_a_request_are_those_every_model_of_its_languages_can_do():
    catalogue = Catalogue.build(select(routes={"de": "whisper-large-v3-turbo"}), Path("."), threads=1)
    assert catalogue.options(["es"]) == {"transcript_mode": ["verbatim", "clean"], "region_max_seconds": {"min": 1.0, "max": 35.0}}
    assert catalogue.options(["es", "de"]) == {"transcript_mode": ["verbatim"], "region_max_seconds": {"min": 1.0, "max": 30.0}}
    assert catalogue.options([]) == catalogue.options(["es", "de"])
    assert catalogue.options(["eu"]) == catalogue.options([])


def test_options_a_model_cannot_do_are_refused_with_what_may_be_sent_instead():
    catalogue = Catalogue.build(select(model="whisper-small"), Path("."), threads=1)
    catalogue.check(["es"], "verbatim", 30)
    with pytest.raises(EngineError) as clean:
        catalogue.check(["es"], "clean")
    assert (clean.value.status, clean.value.code) == (422, "option_unsupported")
    assert clean.value.allowed == {"transcript_mode": ["verbatim"], "region_max_seconds": {"min": 1.0, "max": 30.0}}
    for seconds in (0.5, 31):
        with pytest.raises(EngineError, match="between 1 and 30"):
            catalogue.check(["es"], "verbatim", seconds)


def test_an_entry_may_not_declare_what_its_adapter_cannot_do(tmp_path: Path):
    file = tmp_path / "models.json"
    entry = {"name": "one", "adapter": "whisper", "repository": "example/one", "revision": "1" * 40, "languages": ["en"]}
    for wrong in ({"transcript_modes": ["verbatim", "clean"]}, {"transcript_modes": ["clean"]}, {"clip_seconds": 0.5}):
        file.write_text(json.dumps({"default": "one", "models": [{**entry, **wrong}]}), encoding="utf-8")
        with pytest.raises(ValueError, match="declares"):
            select(str(file))
    file.write_text(json.dumps({"default": "one", "models": [entry]}), encoding="utf-8")
    model = Catalogue.build(select(str(file)), tmp_path, threads=1).default
    assert (model.transcript_modes, model.clip_seconds) == (("verbatim",), 30.0)
