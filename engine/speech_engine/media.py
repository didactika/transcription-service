"""Reading the audio of a media from an address, safely.

The address is checked before anything is read: HTTPS only, never a private, loopback or
link-local address, and the hosts of the allowed list when there is one. Every
redirection is checked again, except against the list: an allowed host may hand the
medium over to wherever it keeps it. ffmpeg then reads the final address with a closed list of
protocols and writes 16 kHz mono PCM to the cache; the video is never kept.

Every request says where it comes from with a `Referer`: the origin of the address the
engine was given, never the rest of it. A store that refuses whoever arrives from nowhere
(a CDN that blocks direct access) then serves what the address led to.

Reading never outlives its reason: ffprobe and ffmpeg are killed as soon as the caller goes
away, and a medium may take only time in proportion to its length, plus a margin, never
more than the timeout of any medium.
"""

import ipaddress
import json
import re
import socket
import subprocess
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

import numpy as np

from .errors import EngineError, client_gone
from .protocols import Cancelled, never_cancelled

SAMPLE_RATE = 16000
MAX_REDIRECTS = 5
POLL_SECONDS = 0.25
"""How often a running ffprobe or ffmpeg is looked at: its time, and whether its caller went away."""
ONE_THREAD = ["-threads", "1"]
"""ffprobe and ffmpeg decode on one thread: reading audio needs no more, and each download is
counted as one core in the plan (by default they take one thread per core of the host)."""
ONE_FILTER_THREAD = ["-filter_threads", "1"]
"""ffmpeg resamples on one thread too."""
ACCESS_DENIED_STATUSES = (401, 403, 410)
FFMPEG_ACCESS_DENIED = re.compile(r"Server returned (401|403)\b|Server returned 4XX Client Error")
FFMPEG_NOT_FOUND = re.compile(r"Server returned 404\b")
FFMPEG_PASSING = re.compile(r"Server returned (5XX|429)|Connection (refused|reset|timed out)|Network is unreachable|No route to host"
                            r"|Operation timed out|Input/output error|Temporary failure in name resolution|Failed to resolve")


def is_private(address: str) -> bool:
    """Whether an IP address is not a public one.

    :param address: An IPv4 or IPv6 address.
    :returns: Whether it is private, loopback, link-local, shared or reserved.
    """
    ip = ipaddress.ip_address(address)
    if isinstance(ip, ipaddress.IPv6Address) and ip.ipv4_mapped:
        ip = ip.ipv4_mapped
    return not ip.is_global or ip.is_multicast


def origin_of(url: str) -> str:
    """The origin of an address, which the engine gives as where it comes from.

    Only the origin: the path and the query of an address may be what gives access to it.

    :param url: The address the engine was given.
    :returns: Its scheme and host, with a closing slash.
    """
    parsed = urllib.parse.urlsplit(url)
    return f"{parsed.scheme}://{parsed.netloc.rpartition('@')[2]}/"


class AddressGuard:
    """Decides whether the engine may read an address."""

    def __init__(self, allowed_hosts: tuple[str, ...], allow_private: bool) -> None:
        """
        :param allowed_hosts: Hosts that may be read; any public host when empty.
        :param allow_private: Lets private addresses and HTTP through; tests and closed networks only.
        """
        self.allowed_hosts = allowed_hosts
        self.allow_private = allow_private

    def check(self, url: str, redirected: bool = False) -> str:
        """Checks one address.

        :param url: The address.
        :param redirected: Whether an address already checked led here; the allowed list
            names who may hand a medium over, not where that host keeps it.
        :returns: The address.
        :raises EngineError: 422 `media_host_not_allowed` when it may not be read.
        """
        parsed = urllib.parse.urlsplit(url)
        if parsed.scheme != "https" and not (self.allow_private and parsed.scheme == "http"):
            raise EngineError(422, "media_host_not_allowed", "Only HTTPS addresses are read")
        if parsed.username or parsed.password or not parsed.hostname:
            raise EngineError(422, "media_host_not_allowed", "The address is not acceptable")
        host = parsed.hostname.lower()
        if self.allowed_hosts and not redirected and host not in self.allowed_hosts:
            raise EngineError(422, "media_host_not_allowed", "The host is not in the allowed list")
        if self.allow_private:
            return url
        try:
            addresses = {info[4][0] for info in socket.getaddrinfo(host, parsed.port or 443)}
        except socket.gaierror as error:
            raise EngineError(422, "media_unreachable", "The host does not resolve", retryable=True) from error
        if any(is_private(address) for address in addresses):
            raise EngineError(422, "media_host_not_allowed", "The address points to a private network")
        return url

    def resolve(self, url: str, timeout: float) -> str:
        """Follows the redirections of an address, checking each one, and returns the
        final address ffmpeg may read.

        :param url: The address given.
        :param timeout: Seconds to wait for each answer.
        :returns: The final address.
        :raises EngineError: When an address may not be read, does not answer or refuses access.
        """
        current = self.check(url)
        referer = origin_of(url)
        for _hop in range(MAX_REDIRECTS + 1):
            request = urllib.request.Request(current, method="GET", headers={"Range": "bytes=0-0", "Referer": referer})
            opener = urllib.request.build_opener(_NoRedirect())
            try:
                with opener.open(request, timeout=timeout) as response:
                    response.read(1)
                    return current
            except urllib.error.HTTPError as error:
                if error.code in (301, 302, 303, 307, 308) and error.headers.get("Location"):
                    current = self.check(urllib.parse.urljoin(current, error.headers["Location"]), redirected=True)
                    continue
                raise failure_of_status(error.code, error.headers.get("Retry-After") if error.headers else None) from error
            except (urllib.error.URLError, TimeoutError, OSError) as error:
                raise EngineError(422, "media_unreachable", "The address does not answer", retryable=True) from error
        raise EngineError(422, "media_unreachable", "Too many redirections")


def failure_of_status(status: int, retry_after: str | None = None) -> EngineError:
    """The error of an address that answered with an HTTP error.

    401, 403 and 410 say that the address no longer gives access, as a signed address that
    expired or was revoked does: the service then asks for a new address. 404 says that
    nothing is there. Anything else, such as a store that is down for a while (502, 503,
    504) or a limit of requests (429), may pass: the reading is tried again later.

    :param status: The HTTP status.
    :param retry_after: The `Retry-After` the address sent, if any; told in the message.
    :returns: The error.
    """
    if status in ACCESS_DENIED_STATUSES:
        return EngineError(422, "media_access_denied", f"The address no longer gives access ({status})", retryable=True)
    if status == 404:
        return EngineError(422, "media_unreachable", "Nothing is at the address")
    wait = f"; it asks to try again in {retry_after.strip()} s" if retry_after and retry_after.strip().isdigit() else ""
    return EngineError(422, "media_unreachable", f"The address answered {status}{wait}", retryable=True)


def failure_of_reading(stderr: str) -> EngineError | None:
    """The error of a reading by ffprobe or ffmpeg that failed on the way to the medium, from
    what it wrote; the address may answer an error after the engine checked it, when a grant
    runs out or its store goes down in between.

    ffmpeg names 401, 403 and 404 and gathers the other client errors (410 among them) and
    every server error under one message each: any client error but 404 is taken as an
    address that no longer gives access, and server errors, 429 and the network failing as
    passing.

    :param stderr: What ffprobe or ffmpeg wrote.
    :returns: The error, or None when the reading failed on the medium itself.
    """
    if FFMPEG_ACCESS_DENIED.search(stderr):
        return EngineError(422, "media_access_denied", "The address no longer gives access", retryable=True)
    if FFMPEG_NOT_FOUND.search(stderr):
        return EngineError(422, "media_unreachable", "Nothing is at the address")
    if FFMPEG_PASSING.search(stderr):
        return EngineError(422, "media_unreachable", "The address failed while the medium was read", retryable=True)
    return None


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    """Hands every redirection back, so that each hop is checked."""

    def redirect_request(self, *args, **kwargs):
        return None


def run_until(command: list[str], timeout: float, cancelled: Cancelled) -> tuple[int, str, str]:
    """Runs a program while it has time and its caller is still there.

    The program is looked at every :data:`POLL_SECONDS`; it is killed and reaped as soon as
    its time is over or the caller went away, so that nothing keeps reading for nobody.

    :param command: The program and its arguments.
    :param timeout: Seconds it may run.
    :param cancelled: Tells whether the caller went away.
    :returns: Its exit code and what it wrote to its standard output and to its standard error.
    :raises subprocess.TimeoutExpired: When its time was over.
    :raises EngineError: 499 `client_gone` when the caller went away.
    """
    deadline = time.monotonic() + timeout
    with subprocess.Popen(command, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True) as process:
        while True:
            try:
                stdout, stderr = process.communicate(timeout=max(0.0, min(POLL_SECONDS, deadline - time.monotonic())))
                return process.returncode, stdout, stderr
            except subprocess.TimeoutExpired:
                pass
            if cancelled():
                _stop(process)
                raise client_gone()
            if time.monotonic() >= deadline:
                _stop(process)
                raise subprocess.TimeoutExpired(command, timeout)


def _stop(process: subprocess.Popen) -> None:
    """Kills a program and reaps it, so that it leaves no process behind.

    :param process: The program.
    """
    process.kill()
    process.communicate()


def download_budget(duration: float, timeout: float, per_second: float | None, margin_seconds: float) -> float:
    """Seconds a medium may take to be read: in proportion to its length, never more than the timeout.

    :param duration: Its length in seconds; 0 when unknown.
    :param timeout: The longest any medium may take.
    :param per_second: Seconds of reading allowed per second of media; no proportion when None.
    :param margin_seconds: Seconds added to the proportion.
    :returns: The seconds.
    """
    if per_second is None or duration <= 0:
        return timeout
    return min(timeout, duration * per_second + margin_seconds)


def probe_command(url: str, referer: str | None = None) -> list[str]:
    """The ffprobe that tells the length of a media and whether it has audio, on one thread.

    :param url: The final address.
    :param referer: Where the engine says it comes from, when the address was reached from another.
    :returns: The program and its arguments.
    """
    return ["ffprobe", "-v", "error", "-protocol_whitelist", "https,http,tls,tcp,file,crypto", *ONE_THREAD,
            *(["-referer", referer] if referer else []),
            "-show_entries", "format=duration:stream=codec_type", "-of", "json", url]


def extract_command(url: str, target: Path, max_seconds: int, referer: str | None = None) -> list[str]:
    """The ffmpeg that writes the audio of a media as 16 kHz mono PCM, decoding and resampling
    on one thread.

    :param url: The final address.
    :param target: The file to write.
    :param max_seconds: Longest audio read.
    :param referer: Where the engine says it comes from, when the address was reached from another.
    :returns: The program and its arguments.
    """
    return ["ffmpeg", "-nostdin", "-v", "error", "-protocol_whitelist", "https,http,tls,tcp,file,crypto", *ONE_THREAD, *ONE_FILTER_THREAD,
            *(["-referer", referer] if referer else []),
            "-i", url, "-vn", "-ac", "1", "-ar", str(SAMPLE_RATE), "-t", str(max_seconds),
            "-f", "s16le", "-y", str(target)]


def probe(url: str, timeout: float, referer: str | None = None, cancelled: Cancelled = never_cancelled) -> dict:
    """What ffprobe says about a media.

    :param url: The final address.
    :param timeout: Seconds before giving up.
    :param referer: Where the engine says it comes from, when the address was reached from another.
    :param cancelled: Tells whether the caller went away.
    :returns: Its duration in seconds and whether it has audio.
    :raises EngineError: 422 `media_access_denied` or `media_unreachable` when the address
        fails, 422 `media_unsupported` when the media cannot be read, 499 `client_gone`
        when the caller went away.
    """
    command = probe_command(url, referer)
    try:
        returncode, stdout, stderr = run_until(command, timeout, cancelled)
    except subprocess.TimeoutExpired as error:
        raise EngineError(422, "media_unreachable", "Reading the media took too long", retryable=True) from error
    if returncode != 0:
        raise failure_of_reading(stderr) or EngineError(422, "media_unsupported", "The media could not be read")
    info = json.loads(stdout or "{}")
    has_audio = any(stream.get("codec_type") == "audio" for stream in info.get("streams", []))
    duration = float(info.get("format", {}).get("duration") or 0)
    return {"duration": duration, "has_audio": has_audio}


def extract_pcm(url: str, target: Path, max_seconds: int, timeout: int, referer: str | None = None, cancelled: Cancelled = never_cancelled,
                per_second: float | None = None, margin_seconds: float = 0) -> float:
    """Writes the audio of a media as 16 kHz mono 16-bit PCM.

    :param url: The final address.
    :param target: The file to write.
    :param max_seconds: Longest audio read.
    :param timeout: Seconds before giving up, whatever the length of the media.
    :param referer: Where the engine says it comes from, when the address was reached from another.
    :param cancelled: Tells whether the caller went away; the reading stops at once when it has.
    :param per_second: Seconds of reading allowed per second of media, once its length is
        known; only the timeout bounds the reading when None.
    :param margin_seconds: Seconds added to that proportion.
    :returns: Seconds of audio written.
    :raises EngineError: When the address fails, the media has no readable audio, is too long or takes too long,
        or 499 `client_gone` when the caller went away; nothing is left on disk then.
    """
    info = probe(url, min(timeout, 120), referer, cancelled)
    if not info["has_audio"]:
        raise EngineError(422, "media_unsupported", "The media has no audio track")
    if info["duration"] > max_seconds:
        raise EngineError(422, "media_too_long", f"The media is longer than {max_seconds} seconds")
    partial = target.with_suffix(".partial")
    command = extract_command(url, partial, max_seconds, referer)
    try:
        returncode, _stdout, stderr = run_until(command, download_budget(info["duration"], timeout, per_second, margin_seconds), cancelled)
    except subprocess.TimeoutExpired as error:
        partial.unlink(missing_ok=True)
        raise EngineError(422, "media_unreachable", "Reading the audio took too long", retryable=True) from error
    except BaseException:
        partial.unlink(missing_ok=True)
        raise
    if returncode != 0:
        partial.unlink(missing_ok=True)
        raise failure_of_reading(stderr) or EngineError(422, "media_unsupported", "The audio could not be decoded")
    if partial.stat().st_size < 2:
        partial.unlink(missing_ok=True)
        raise EngineError(422, "media_unsupported", "No audio could be read from the media")
    partial.replace(target)
    return target.stat().st_size / 2 / SAMPLE_RATE


def as_float(samples: np.ndarray) -> np.ndarray:
    """Samples as float32 between -1 and 1, in one copy.

    :param samples: float32 samples, returned as they are, or 16-bit PCM (an array or a slice
        of a memory map), scaled.
    :returns: The samples.
    """
    if samples.dtype != np.int16:
        return np.asarray(samples, dtype="float32")
    scaled = np.asarray(samples, dtype="float32")
    scaled *= 1 / 32768.0
    return scaled


def read_pcm(path: Path) -> np.ndarray:
    """Reads PCM written by :func:`extract_pcm` as float32 samples.

    :param path: The file.
    :returns: The samples, between -1 and 1.
    """
    return as_float(np.fromfile(path, dtype="<i2"))
