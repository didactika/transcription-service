import json
from pathlib import Path

import pytest

from speech_engine.capacity import work_out
from speech_engine.catalogue import Catalogue, parse_routes, select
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
    assert work_out(16, memory, 0.8, model_bytes=light.memory_bytes, slot_bytes=light.slot_memory_bytes).slots == 4
    assert work_out(16, memory, 0.8, model_bytes=heavy.memory_bytes, slot_bytes=heavy.slot_memory_bytes).slots == 1


def test_each_model_answers_for_the_languages_it_transcribes_here():
    selection = select(model="parakeet-tdt-0.6b-v3-int8", routes={"ja": "whisper-large-v3-turbo", "de": "whisper-large-v3-turbo"})
    shares = Catalogue.build(selection, Path("."), threads=1).shares()
    assert shares["whisper-large-v3-turbo"] == ["de", "ja"]
    assert "de" not in shares["parakeet-tdt-0.6b-v3-int8"] and "es" in shares["parakeet-tdt-0.6b-v3-int8"]
    assert shares["whisper-tiny"] == []
