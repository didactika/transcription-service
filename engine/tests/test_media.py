import os
import time
from pathlib import Path

import pytest

from speech_engine.errors import EngineError
from speech_engine.media import (AddressGuard, download_budget, extract_command, extract_pcm, failure_of_reading, is_private, origin_of, probe_command,
                                 read_pcm)
from tests.conftest import silence, tone, wav


def slow_medium(media_server, path: str, seconds: float = 60, pause: float = 0.1) -> str:
    """A medium the media server drips, so that reading it takes far longer than any test.

    :param media_server: The media server.
    :param path: Where it is served.
    :param seconds: Its length.
    :param pause: Seconds between its chunks.
    :returns: Its address.
    """
    media_server.files[path] = wav(tone(seconds, 0.5))
    media_server.slow[path] = pause
    return f"{media_server.base}{path}"


def children_named(name: str) -> list[int]:
    """Processes of a program started by this one, running or left unreaped.

    :param name: The program.
    :returns: Their ids.
    """
    found = []
    for stat in Path("/proc").glob("[0-9]*/stat"):
        try:
            text = stat.read_text()
        except OSError:
            continue
        fields = text[text.rindex(")") + 2:].split()
        if text[text.index("(") + 1:text.rindex(")")] == name and int(fields[1]) == os.getpid():
            found.append(int(stat.parent.name))
    return found


def test_private_and_reserved_addresses_are_told_apart_from_public_ones():
    for address in ["127.0.0.1", "10.1.2.3", "172.16.0.1", "192.168.1.1", "169.254.169.254", "100.64.0.1", "::1", "fd00::1", "::ffff:10.0.0.1"]:
        assert is_private(address), address
    assert not is_private("93.184.216.34")


def test_the_guard_refuses_http_credentials_private_hosts_and_hosts_off_the_list():
    guard = AddressGuard((), allow_private=False)
    for url in ["http://media.example.org/a.mp4", "https://user:pass@media.example.org/a.mp4", "https://127.0.0.1/a.mp4", "https://10.0.0.1/a.mp4"]:
        with pytest.raises(EngineError) as error:
            guard.check(url)
        assert error.value.code == "media_host_not_allowed"
    with pytest.raises(EngineError):
        AddressGuard(("media.example.org",), allow_private=True).check("https://other.example.org/a.mp4")


def test_every_redirection_is_checked_again(media_server):
    media_server.files["/final.wav"] = wav(tone(1, 0.5))
    media_server.redirects["/start.wav"] = "/final.wav"
    media_server.redirects["/escape.wav"] = "https://127.0.0.1/secret"
    guard = AddressGuard((), allow_private=True)
    assert guard.resolve(f"{media_server.base}/start.wav", 5).endswith("/final.wav")
    strict = AddressGuard(("127.0.0.1",), allow_private=True)
    assert strict.resolve(f"{media_server.base}/start.wav", 5).endswith("/final.wav")


def test_an_allowed_host_may_redirect_to_a_host_off_the_list(media_server):
    media_server.files["/final.wav"] = wav(tone(1, 0.5))
    elsewhere = media_server.base.replace("127.0.0.1", "localhost")
    media_server.redirects["/grant"] = f"{elsewhere}/final.wav"
    strict = AddressGuard(("127.0.0.1",), allow_private=True)
    assert strict.resolve(f"{media_server.base}/grant", 5) == f"{elsewhere}/final.wav"
    with pytest.raises(EngineError) as error:
        strict.resolve(f"{elsewhere}/final.wav", 5)
    assert error.value.code == "media_host_not_allowed"


def test_a_store_that_refuses_whoever_comes_from_nowhere_serves_what_the_address_led_to(media_server, tmp_path):
    media_server.files["/kept.wav"] = wav(tone(2, 0.5))
    elsewhere = media_server.base.replace("127.0.0.1", "localhost")
    given = f"{media_server.base}/grant-of-kept?token=secret-example"
    media_server.redirects["/grant-of-kept?token=secret-example"] = f"{elsewhere}/kept.wav"
    media_server.referers["/kept.wav"] = f"{media_server.base}/"
    guard = AddressGuard((), allow_private=True)
    assert origin_of(given) == f"{media_server.base}/"
    assert origin_of("https://user:pass@media.example.org:8443/a/b.mp4?token=x") == "https://media.example.org:8443/"
    final = guard.resolve(given, 5)
    assert final == f"{elsewhere}/kept.wav"
    assert round(extract_pcm(final, tmp_path / "kept.pcm", 3600, 60, origin_of(given)), 1) == 2.0
    with pytest.raises(EngineError) as error:
        extract_pcm(final, tmp_path / "refused.pcm", 3600, 60)
    assert error.value.code == "media_access_denied"


def test_a_redirection_is_still_refused_when_it_is_not_https_or_leads_to_a_private_address():
    guard = AddressGuard(("media.example.org",), allow_private=False)
    for url in ["http://cdn.example.org/a.mp4", "https://user:pass@cdn.example.org/a.mp4", "https://127.0.0.1/a.mp4", "https://169.254.169.254/latest"]:
        with pytest.raises(EngineError) as error:
            guard.check(url, redirected=True)
        assert error.value.code == "media_host_not_allowed"


def test_an_address_without_access_is_told_from_one_that_does_not_answer(media_server):
    media_server.status["/expired.wav"] = 403
    guard = AddressGuard((), allow_private=True)
    with pytest.raises(EngineError) as denied:
        guard.resolve(f"{media_server.base}/expired.wav", 5)
    assert denied.value.code == "media_access_denied" and denied.value.retryable
    with pytest.raises(EngineError) as missing:
        guard.resolve(f"{media_server.base}/missing.wav", 5)
    assert missing.value.code == "media_unreachable"


def test_the_audio_is_written_as_16_khz_mono_pcm(media_server, tmp_path):
    media_server.files["/two-seconds.wav"] = wav(tone(2, 0.5))
    seconds = extract_pcm(f"{media_server.base}/two-seconds.wav", tmp_path / "a.pcm", 3600, 60)
    assert abs(seconds - 2) < 0.05
    assert len(read_pcm(tmp_path / "a.pcm")) == pytest.approx(32000, abs=200)


def test_a_medium_longer_than_the_limit_is_refused_before_reading_it(media_server, tmp_path):
    media_server.files["/long.wav"] = wav(tone(5, 0.5))
    with pytest.raises(EngineError) as error:
        extract_pcm(f"{media_server.base}/long.wav", tmp_path / "b.pcm", 3, 60)
    assert error.value.code == "media_too_long"


def test_a_file_that_is_not_media_is_unsupported(media_server, tmp_path):
    media_server.files["/text.wav"] = b"this is not audio at all"
    with pytest.raises(EngineError) as error:
        extract_pcm(f"{media_server.base}/text.wav", tmp_path / "c.pcm", 3600, 60)
    assert error.value.code == "media_unsupported"


def test_a_medium_with_no_audio_at_all_is_unsupported(media_server, tmp_path):
    media_server.files["/empty.wav"] = wav(silence(0))
    with pytest.raises(EngineError) as error:
        extract_pcm(f"{media_server.base}/empty.wav", tmp_path / "d.pcm", 3600, 60)
    assert error.value.code == "media_unsupported"
    assert not (tmp_path / "d.pcm").exists()


def test_a_reading_whose_caller_went_away_stops_at_once_and_leaves_nothing(media_server, tmp_path):
    url = slow_medium(media_server, "/slow-gone.wav")
    target = tmp_path / "gone.pcm"
    partial = target.with_suffix(".partial")
    begun = time.monotonic()
    gone: list[float] = []

    def cancelled() -> bool:
        if not gone and partial.exists() and time.monotonic() - begun > 0.5:
            gone.append(time.monotonic())
        return bool(gone)

    with pytest.raises(EngineError) as error:
        extract_pcm(url, target, 3600, 30, cancelled=cancelled)
    assert error.value.code == "client_gone" and error.value.status == 499 and error.value.retryable
    assert gone and time.monotonic() - gone[0] < 2
    assert not target.exists() and not partial.exists()
    assert children_named("ffmpeg") == [] and children_named("ffprobe") == []


def test_a_reading_may_take_only_time_in_proportion_to_the_length_of_the_medium(media_server, tmp_path):
    assert download_budget(600, 3600, 0.25, 120) == 270
    assert download_budget(36000, 3600, 0.25, 120) == 3600
    assert download_budget(0, 3600, 0.25, 120) == 3600
    assert download_budget(600, 3600, None, 120) == 3600
    url = slow_medium(media_server, "/slow-late.wav")
    target = tmp_path / "late.pcm"
    begun = time.monotonic()
    with pytest.raises(EngineError) as error:
        extract_pcm(url, target, 3600, 60, per_second=0, margin_seconds=1)
    assert error.value.code == "media_unreachable" and "took too long" in error.value.message
    assert time.monotonic() - begun < 10
    assert not target.exists() and not target.with_suffix(".partial").exists()
    assert children_named("ffmpeg") == []


def test_ffprobe_and_ffmpeg_decode_on_one_thread():
    probing = probe_command("https://cdn.example.org/a.mp4", "https://cdn.example.org/")
    assert probing[probing.index("-threads") + 1] == "1" and probing.index("-threads") < probing.index("https://cdn.example.org/a.mp4")
    extracting = extract_command("https://cdn.example.org/a.mp4", Path("/tmp/a.partial"), 3600)
    assert extracting[extracting.index("-threads") + 1] == "1" and extracting.index("-threads") < extracting.index("-i")
    assert extracting[extracting.index("-filter_threads") + 1] == "1"


@pytest.mark.parametrize("status", [401, 403, 410])
def test_an_expired_or_revoked_grant_asks_for_a_new_address(media_server, status):
    media_server.status[f"/grant-{status}.wav"] = status
    with pytest.raises(EngineError) as denied:
        AddressGuard((), allow_private=True).resolve(f"{media_server.base}/grant-{status}.wav", 5)
    assert denied.value.code == "media_access_denied" and denied.value.retryable


@pytest.mark.parametrize("status", [502, 503, 504])
def test_a_store_down_for_a_while_is_tried_again(media_server, status):
    media_server.status[f"/down-{status}.wav"] = status
    media_server.answer_headers[f"/down-{status}.wav"] = {"Retry-After": "30"}
    with pytest.raises(EngineError) as down:
        AddressGuard((), allow_private=True).resolve(f"{media_server.base}/down-{status}.wav", 5)
    assert down.value.code == "media_unreachable" and down.value.retryable
    assert f"answered {status}" in down.value.message and "30 s" in down.value.message


@pytest.mark.parametrize(("status", "code", "retryable"), [(403, "media_access_denied", True), (410, "media_access_denied", True),
                                                           (404, "media_unreachable", False), (502, "media_unreachable", True),
                                                           (503, "media_unreachable", True), (504, "media_unreachable", True)])
def test_an_address_that_fails_once_checked_is_told_from_a_medium_that_cannot_be_read(media_server, tmp_path, status, code, retryable):
    media_server.status[f"/late-{status}.wav"] = status
    with pytest.raises(EngineError) as error:
        extract_pcm(f"{media_server.base}/late-{status}.wav", tmp_path / "late.pcm", 3600, 30)
    assert (error.value.code, error.value.retryable) == (code, retryable)
    assert not (tmp_path / "late.pcm").exists()


def test_what_ffmpeg_writes_tells_the_failure_of_the_address():
    assert failure_of_reading("Error opening input: Server returned 4XX Client Error, but not one of 40{0,1,3,4}").code == "media_access_denied"
    assert failure_of_reading("Error opening input: Server returned 5XX Server Error reply").retryable
    assert failure_of_reading("Error opening input: Connection refused").code == "media_unreachable"
    assert failure_of_reading("Invalid data found when processing input") is None
