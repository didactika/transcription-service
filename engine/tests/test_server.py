import http.client
import json
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

import numpy as np
import pytest

from speech_engine.capacity import work_out
from speech_engine.catalogue import Catalogue
from speech_engine.config import EngineConfig
from speech_engine.engine import SpeechEngine
from speech_engine.regions import EnergyDetector
from speech_engine.server import serve
from tests.conftest import silence, tone, wav

TOKEN = "t" * 40


@pytest.fixture()
def engine_url(request: pytest.FixtureRequest, tmp_path: Path):
    config = EngineConfig(port=0, token=TOKEN, cache_dir=tmp_path / "cache", allow_private_networks=True, model="fake", language_min_span_seconds=1.0,
                          **getattr(request, "param", {}))
    plan = work_out(cores=2, memory=8 * 1024**3, share=0.8, slots=1, threads=1, batch=4, downloads=2)
    engine = SpeechEngine(config, plan, Catalogue.load("", tmp_path, 1, use_fake=True), EnergyDetector())
    ready = threading.Event()
    ready.set()
    server = serve(engine, ready)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    yield f"http://127.0.0.1:{server.server_address[1]}", engine
    server.shutdown()


def call(method: str, url: str, body: dict | None = None, token: str | None = TOKEN) -> tuple[int, dict | str]:
    data = None if body is None else json.dumps(body).encode()
    request = urllib.request.Request(url, data=data, method=method, headers={"Content-Type": "application/json", **({"Authorization": f"Bearer {token}"} if token else {})})
    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            text = response.read().decode()
            return response.status, (json.loads(text) if text and response.headers.get("Content-Type", "").startswith("application/json") else text)
    except urllib.error.HTTPError as error:
        text = error.read().decode()
        return error.code, (json.loads(text) if text else {})


def bilingual() -> np.ndarray:
    return np.concatenate([silence(0.5), tone(6, 0.5), silence(1), tone(5, 0.05), silence(1), tone(0.5, 0.05), silence(1), tone(6, 0.5), silence(0.5)])


def test_health_is_open_and_everything_else_needs_the_token(engine_url):
    base, _engine = engine_url
    assert call("GET", f"{base}/engine/v1/health", token=None)[0] == 200
    assert call("GET", f"{base}/engine/v1/capacity", token=None)[0] == 401
    assert call("GET", f"{base}/engine/v1/capacity", token="wrong" * 10)[0] == 401
    capacity = call("GET", f"{base}/engine/v1/capacity")[1]
    assert capacity["slots"] == 1
    assert (capacity["model"], capacity["language_model"], capacity["language_routes"]) == ("fake", "fake", {})
    assert capacity["models"] == [{"name": "fake", "languages": ["en", "es", "fr", "it", "pt"]}]


def test_a_medium_with_two_languages_is_mapped_region_by_region(engine_url, media_server):
    base, _engine = engine_url
    media_server.files["/bilingual.wav"] = wav(bilingual())
    status, prepared = call("POST", f"{base}/engine/v1/media", {"url": f"{media_server.base}/bilingual.wav", "languages": ["es", "en"]})
    assert status == 200
    assert [region["language"] for region in prepared["regions"]] == ["es", "en", "en", "es"]
    assert [item["language"] for item in prepared["languages"]] == ["es", "en"]
    assert prepared["languages"][0]["share"] > 0.6
    assert abs(prepared["duration_ms"] - len(bilingual()) / 16) < 100


def test_a_single_expected_language_is_taken_without_identifying(engine_url, media_server):
    base, _engine = engine_url
    media_server.files["/single.wav"] = wav(bilingual())
    _status, prepared = call("POST", f"{base}/engine/v1/media", {"url": f"{media_server.base}/single.wav", "languages": ["fr"]})
    assert {region["language"] for region in prepared["regions"]} == {"fr"}
    assert prepared["languages"] == [{"language": "fr", "speech_ms": prepared["speech_ms"], "share": 1.0, "confidence": 1.0, "supported": True}]


@pytest.mark.parametrize("engine_url", [{"language_candidates": ("pt", "it")}], indirect=True)
def test_a_request_without_languages_chooses_among_the_candidates_of_the_engine(engine_url, media_server):
    base, _engine = engine_url
    media_server.files["/open.wav"] = wav(bilingual())
    _status, prepared = call("POST", f"{base}/engine/v1/media", {"url": f"{media_server.base}/open.wav", "languages": []})
    assert [region["language"] for region in prepared["regions"]] == ["pt", "it", "it", "pt"]
    _status, stated = call("POST", f"{base}/engine/v1/media", {"url": f"{media_server.base}/open.wav", "languages": ["es", "en"]})
    assert [region["language"] for region in stated["regions"]] == ["es", "en", "en", "es"]


@pytest.mark.parametrize("engine_url", [{"language_candidates": ("pt",)}], indirect=True)
def test_a_single_candidate_is_taken_without_identifying(engine_url, media_server):
    base, _engine = engine_url
    media_server.files["/only.wav"] = wav(bilingual())
    _status, prepared = call("POST", f"{base}/engine/v1/media", {"url": f"{media_server.base}/only.wav", "languages": []})
    assert {(region["language"], region["confidence"]) for region in prepared["regions"]} == {("pt", 1.0)}


def test_regions_are_transcribed_each_with_its_language_and_times_from_the_start(engine_url, media_server):
    base, _engine = engine_url
    media_server.files["/words.wav"] = wav(bilingual())
    _status, prepared = call("POST", f"{base}/engine/v1/media", {"url": f"{media_server.base}/words.wav", "languages": ["es", "en"]})
    status, result = call("POST", f"{base}/engine/v1/media/{prepared['media_id']}/windows", {"regions": prepared["regions"]})
    assert status == 200
    words = result["words"]
    assert words == sorted(words, key=lambda word: word["start_ms"])
    assert {word["language"] for word in words} == {"es", "en"}
    first = prepared["regions"][0]
    assert words[0]["start_ms"] == first["start_ms"] and words[0]["text"] == "es0"
    assert set(result["models"]) == {"es", "en"} and all(isinstance(name, str) and name for name in result["models"].values())


def test_a_language_without_a_model_is_refused(engine_url, media_server):
    base, _engine = engine_url
    media_server.files["/basque.wav"] = wav(tone(3, 0.5))
    _status, prepared = call("POST", f"{base}/engine/v1/media", {"url": f"{media_server.base}/basque.wav", "languages": ["eu"]})
    assert prepared["languages"][0]["supported"] is False
    status, body = call("POST", f"{base}/engine/v1/media/{prepared['media_id']}/windows", {"regions": prepared["regions"]})
    assert status == 422 and body["code"] == "language_unsupported"


def test_a_released_medium_is_gone(engine_url, media_server):
    base, engine = engine_url
    media_server.files["/release.wav"] = wav(tone(2, 0.5))
    _status, prepared = call("POST", f"{base}/engine/v1/media", {"url": f"{media_server.base}/release.wav", "languages": ["en"]})
    assert call("DELETE", f"{base}/engine/v1/media/{prepared['media_id']}")[0] == 204
    assert engine.cache.count() == 0
    status, body = call("POST", f"{base}/engine/v1/media/{prepared['media_id']}/windows", {"regions": prepared["regions"]})
    assert status == 404 and body["code"] == "media_not_found"


def test_a_full_engine_refuses_at_once_with_429(engine_url, media_server):
    base, engine = engine_url
    media_server.files["/busy.wav"] = wav(tone(2, 0.5))
    with engine.downloads.take(), engine.downloads.take():
        status, body = call("POST", f"{base}/engine/v1/media", {"url": f"{media_server.base}/busy.wav"})
    assert status == 429 and body["code"] == "engine_full" and body["retryable"] is True
    assert "speech_engine_refused_full_total 1" in call("GET", f"{base}/metrics")[1]


def test_preparing_a_medium_takes_no_transcription_slot(engine_url, media_server):
    base, engine = engine_url
    media_server.files["/apart.wav"] = wav(tone(2, 0.5))
    with engine.slots.take():
        status, body = call("POST", f"{base}/engine/v1/media", {"url": f"{media_server.base}/apart.wav"})
    assert status == 200 and body["media_id"]


def test_a_downloaded_medium_waits_for_its_analysis_instead_of_being_refused(engine_url, media_server):
    base, engine = engine_url
    media_server.files["/turn.wav"] = wav(tone(2, 0.5))
    held = threading.Event()

    def hold() -> None:
        with engine.preparing.take():
            held.set()
            threading.Event().wait(1.0)

    threading.Thread(target=hold, daemon=True).start()
    held.wait(5)
    status, body = call("POST", f"{base}/engine/v1/media", {"url": f"{media_server.base}/turn.wav"})
    assert status == 200 and body["media_id"]
    capacity = call("GET", f"{base}/engine/v1/capacity")[1]
    assert (capacity["prepare_slots"], capacity["downloads"]) == (1, 2)


def test_bad_requests_are_refused_with_400(engine_url):
    base, _engine = engine_url
    assert call("POST", f"{base}/engine/v1/media", {"languages": ["es"]})[0] == 400
    assert call("POST", f"{base}/engine/v1/media/00000000-0000-4000-8000-000000000000/windows", {"regions": [{"start_ms": 5, "end_ms": 1, "language": "es"}]})[0] == 400


def test_an_unreadable_address_answers_its_code(engine_url, media_server):
    base, _engine = engine_url
    media_server.status["/denied.wav"] = 403
    status, body = call("POST", f"{base}/engine/v1/media", {"url": f"{media_server.base}/denied.wav"})
    assert status == 422 and body["code"] == "media_access_denied"


def test_the_capacity_tells_the_threads_of_every_part_against_the_cores(engine_url):
    base, _engine = engine_url
    capacity = call("GET", f"{base}/engine/v1/capacity")[1]
    assert (capacity["threads_per_slot"], capacity["analysis_threads"]) == (1, 1)
    assert capacity["thread_budget"] == {"slots": 1, "analysis": 1, "downloads": 2, "total": 4, "cores": 2}


def test_a_revoked_address_or_a_store_down_answer_their_codes(engine_url, media_server):
    base, _engine = engine_url
    media_server.status["/gone.wav"] = 410
    media_server.status["/unavailable.wav"] = 503
    media_server.answer_headers["/unavailable.wav"] = {"Retry-After": "30"}
    gone = call("POST", f"{base}/engine/v1/media", {"url": f"{media_server.base}/gone.wav"})
    assert gone[0] == 422 and (gone[1]["code"], gone[1]["retryable"]) == ("media_access_denied", True)
    down = call("POST", f"{base}/engine/v1/media", {"url": f"{media_server.base}/unavailable.wav"})
    assert down[0] == 422 and (down[1]["code"], down[1]["retryable"]) == ("media_unreachable", True)


def test_the_language_of_a_region_is_told_from_its_first_seconds(engine_url, media_server, monkeypatch):
    base, engine = engine_url
    heard: list[int] = []
    identify = engine.catalogue.identifier.identify

    def listen(pieces, candidates):
        heard.extend(len(piece) for piece in pieces)
        return identify(pieces, candidates)

    monkeypatch.setattr(engine.catalogue.identifier, "identify", listen)
    monkeypatch.setattr(engine, "config", EngineConfig(**{**engine.config.__dict__, "language_sample_seconds": 2.0}))
    media_server.files["/long.wav"] = wav(np.concatenate([silence(0.5), tone(9, 0.5), silence(0.5)]))
    status, body = call("POST", f"{base}/engine/v1/media", {"url": f"{media_server.base}/long.wav", "languages": ["es", "en"]})
    assert status == 200 and body["regions"] and all(region["language"] == "es" for region in body["regions"])
    assert heard and max(heard) <= 2 * 16000


def test_a_model_that_groups_pieces_itself_gets_them_all_at_once_in_the_order_of_the_medium(engine_url, media_server, monkeypatch):
    base, engine = engine_url
    calls: list[list[int]] = []
    model = engine.catalogue.default
    transcribe = model.transcribe

    def listen(pieces, language, mode="verbatim"):
        calls.append([len(piece) for piece in pieces])
        return transcribe(pieces, language, mode)

    monkeypatch.setattr(model, "transcribe", listen)
    monkeypatch.setattr(engine, "plan", work_out(cores=2, memory=8 * 1024**3, share=0.8, slots=1, threads=1, batch=2))
    media_server.files["/talk.wav"] = wav(np.concatenate([silence(0.5), tone(4, 0.5), silence(1), tone(1, 0.5), silence(1), tone(3, 0.5), silence(0.5)]))
    _status, prepared = call("POST", f"{base}/engine/v1/media", {"url": f"{media_server.base}/talk.wav", "languages": ["es"]})
    regions = prepared["regions"]
    assert len(regions) == 3
    lengths = [round((region["end_ms"] - region["start_ms"]) * 16) for region in regions]
    call("POST", f"{base}/engine/v1/media/{prepared['media_id']}/windows", {"regions": regions})
    assert [len(batch) for batch in calls] == [2, 1] and calls[0] == sorted(calls[0])
    calls.clear()
    monkeypatch.setattr(model, "packs", True, raising=False)
    status, result = call("POST", f"{base}/engine/v1/media/{prepared['media_id']}/windows", {"regions": list(reversed(regions))})
    assert status == 200 and len(calls) == 1
    assert [abs(heard - expected) <= 16 for heard, expected in zip(calls[0], lengths)] == [True, True, True]
    assert result["words"][0]["start_ms"] == regions[0]["start_ms"]


def test_a_caller_that_goes_away_frees_its_download_and_is_counted_as_abandoned(engine_url, media_server):
    base, engine = engine_url
    media_server.files["/slow-caller.wav"] = wav(tone(60, 0.5))
    media_server.slow["/slow-caller.wav"] = 0.1
    address = urllib.parse.urlsplit(base)
    connection = http.client.HTTPConnection(address.hostname, address.port, timeout=1)
    body = json.dumps({"url": f"{media_server.base}/slow-caller.wav", "languages": ["en"]})
    connection.request("POST", "/engine/v1/media", body, {"Content-Type": "application/json", "Authorization": f"Bearer {TOKEN}"})
    with pytest.raises(TimeoutError):
        connection.getresponse()
    assert engine.downloads.free < engine.plan.downloads
    connection.close()
    deadline = time.monotonic() + 5
    while time.monotonic() < deadline and (engine.downloads.free != engine.plan.downloads or engine.counters.abandoned < 1):
        time.sleep(0.1)
    assert engine.downloads.free == engine.plan.downloads
    assert engine.counters.abandoned == 1 and engine.counters.failed == 0
    assert "speech_engine_abandoned_total 1" in call("GET", f"{base}/metrics")[1]
    assert engine.cache.count() == 0 and not list(engine.config.cache_dir.glob("*"))


def test_the_metrics_count_repetition_loops_found_recovered_and_cut(engine_url):
    base, engine = engine_url
    engine.counters.add(loops_found=3, loops_recovered=2, loops_cut=1)
    metrics = call("GET", f"{base}/metrics")[1]
    assert "speech_engine_loops_found_total 3" in metrics
    assert "speech_engine_loops_recovered_total 2" in metrics
    assert "speech_engine_loops_cut_total 1" in metrics


def test_the_options_of_a_request_are_checked_without_reading_any_medium(engine_url):
    base, _engine = engine_url
    assert call("POST", f"{base}/engine/v1/options", {"languages": ["es"], "transcript_mode": "clean", "region_max_seconds": 35})[0] == 204
    status, refused = call("POST", f"{base}/engine/v1/options", {"languages": ["es"], "region_max_seconds": 40})
    assert (status, refused["code"], refused["retryable"]) == (422, "option_unsupported", False)
    assert refused["allowed"] == {"transcript_mode": ["verbatim", "clean"], "region_max_seconds": {"min": 1.0, "max": 35.0}}
    assert call("POST", f"{base}/engine/v1/options", {"transcript_mode": "tidy"})[0] == 400
    assert call("POST", f"{base}/engine/v1/options", {"region_max_seconds": "long"})[0] == 400


def test_a_clean_transcript_is_asked_of_the_model_also_when_it_decodes_again(engine_url, media_server):
    base, engine = engine_url
    media_server.files["/clean.wav"] = wav(bilingual())
    _status, prepared = call("POST", f"{base}/engine/v1/media", {"url": f"{media_server.base}/clean.wav", "languages": ["es"], "transcript_mode": "clean"})
    status, result = call("POST", f"{base}/engine/v1/media/{prepared['media_id']}/windows", {"regions": prepared["regions"], "transcript_mode": "clean"})
    assert status == 200 and result["words"]
    assert set(engine.catalogue.default.modes) == {"clean"}
    call("POST", f"{base}/engine/v1/media/{prepared['media_id']}/windows", {"regions": prepared["regions"]})
    assert engine.catalogue.default.modes[-1] == "verbatim"


def test_regions_are_cut_no_longer_than_the_request_asks(engine_url, media_server):
    base, _engine = engine_url
    media_server.files["/long.wav"] = wav(np.concatenate([silence(0.5), tone(6, 0.5), silence(0.5)]))
    lengths = lambda prepared: [region["end_ms"] - region["start_ms"] for region in prepared["regions"]]
    _status, default = call("POST", f"{base}/engine/v1/media", {"url": f"{media_server.base}/long.wav", "languages": ["es"]})
    _status, short = call("POST", f"{base}/engine/v1/media", {"url": f"{media_server.base}/long.wav", "languages": ["es"], "region_max_seconds": 2})
    assert lengths(default) == [6000]
    assert lengths(short) == [2000, 2000, 2000]
    status, refused = call("POST", f"{base}/engine/v1/media", {"url": f"{media_server.base}/long.wav", "languages": ["es"], "region_max_seconds": 36})
    assert (status, refused["code"]) == (422, "option_unsupported")


def test_a_model_configured_without_clean_refuses_it_and_says_what_it_writes(tmp_path: Path, media_server):
    file = tmp_path / "models.json"
    file.write_text(json.dumps({"default": "plain", "models": [
        {"name": "plain", "adapter": "fake", "languages": ["en", "es"], "transcript_modes": ["verbatim"], "clip_seconds": 20},
    ]}), encoding="utf-8")
    config = EngineConfig(port=0, token=TOKEN, cache_dir=tmp_path / "cache", allow_private_networks=True)
    plan = work_out(cores=2, memory=8 * 1024**3, share=0.8, slots=1, threads=1, batch=4, downloads=2)
    engine = SpeechEngine(config, plan, Catalogue.load(str(file), tmp_path, 1), EnergyDetector())
    ready = threading.Event()
    ready.set()
    server = serve(engine, ready)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{server.server_address[1]}"
    try:
        allowed = {"transcript_mode": ["verbatim"], "region_max_seconds": {"min": 1.0, "max": 20.0}}
        status, refused = call("POST", f"{base}/engine/v1/options", {"languages": [], "transcript_mode": "clean"})
        assert (status, refused["code"], refused["allowed"]) == (422, "option_unsupported", allowed)
        media_server.files["/plain.wav"] = wav(tone(3, 0.5))
        status, refused = call("POST", f"{base}/engine/v1/media", {"url": f"{media_server.base}/plain.wav", "languages": ["es"], "transcript_mode": "clean"})
        assert (status, refused["code"], refused["allowed"]) == (422, "option_unsupported", allowed)
        _status, prepared = call("POST", f"{base}/engine/v1/media", {"url": f"{media_server.base}/plain.wav", "languages": ["es"]})
        status, refused = call("POST", f"{base}/engine/v1/media/{prepared['media_id']}/windows", {"regions": prepared["regions"], "transcript_mode": "clean"})
        assert (status, refused["code"], refused["allowed"]) == (422, "option_unsupported", allowed)
        assert engine.catalogue.default.modes == []
        assert call("POST", f"{base}/engine/v1/media/{prepared['media_id']}/windows", {"regions": prepared["regions"]})[0] == 200
    finally:
        server.shutdown()
