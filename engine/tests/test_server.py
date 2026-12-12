import json
import threading
import urllib.error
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
def engine_url(tmp_path: Path):
    config = EngineConfig(port=0, token=TOKEN, cache_dir=tmp_path / "cache", allow_private_networks=True, model="fake", language_min_span_seconds=1.0)
    plan = work_out(cores=2, memory=8 * 1024**3, share=0.8, slots=1, threads=1, batch=4)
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
    assert call("GET", f"{base}/engine/v1/capacity")[1]["slots"] == 1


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
    with engine.slots.take():
        status, body = call("POST", f"{base}/engine/v1/media", {"url": f"{media_server.base}/busy.wav"})
    assert status == 429 and body["code"] == "engine_full" and body["retryable"] is True
    assert "speech_engine_refused_full_total 1" in call("GET", f"{base}/metrics")[1]


def test_bad_requests_are_refused_with_400(engine_url):
    base, _engine = engine_url
    assert call("POST", f"{base}/engine/v1/media", {"languages": ["es"]})[0] == 400
    assert call("POST", f"{base}/engine/v1/media/00000000-0000-4000-8000-000000000000/windows", {"regions": [{"start_ms": 5, "end_ms": 1, "language": "es"}]})[0] == 400


def test_an_unreadable_address_answers_its_code(engine_url, media_server):
    base, _engine = engine_url
    media_server.status["/denied.wav"] = 403
    status, body = call("POST", f"{base}/engine/v1/media", {"url": f"{media_server.base}/denied.wav"})
    assert status == 422 and body["code"] == "media_access_denied"
