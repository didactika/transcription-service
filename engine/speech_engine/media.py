"""Reading the audio of a media from an address, safely.

The address is checked before anything is read: HTTPS only, never a private, loopback or
link-local address, and the hosts of the allowed list when there is one. Every
redirection is checked again, except against the list: an allowed host may hand the
medium over to wherever it keeps it. ffmpeg then reads the final address with a closed list of
protocols and writes 16 kHz mono PCM to the cache; the video is never kept.

Every request says where it comes from with a `Referer`: the origin of the address the
engine was given, never the rest of it. A store that refuses whoever arrives from nowhere
(a CDN that blocks direct access) then serves what the address led to.
"""

import ipaddress
import json
import socket
import subprocess
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

import numpy as np

from .errors import EngineError

SAMPLE_RATE = 16000
MAX_REDIRECTS = 5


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
                if error.code in (401, 403, 410):
                    raise EngineError(422, "media_access_denied", "The address no longer gives access", retryable=True) from error
                if error.code == 404:
                    raise EngineError(422, "media_unreachable", "Nothing is at the address") from error
                raise EngineError(422, "media_unreachable", f"The address answered {error.code}", retryable=True) from error
            except (urllib.error.URLError, TimeoutError, OSError) as error:
                raise EngineError(422, "media_unreachable", "The address does not answer", retryable=True) from error
        raise EngineError(422, "media_unreachable", "Too many redirections")


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    """Hands every redirection back, so that each hop is checked."""

    def redirect_request(self, *args, **kwargs):
        return None


def probe(url: str, timeout: int, referer: str | None = None) -> dict:
    """What ffprobe says about a media.

    :param url: The final address.
    :param timeout: Seconds before giving up.
    :param referer: Where the engine says it comes from, when the address was reached from another.
    :returns: Its duration in seconds and whether it has audio.
    :raises EngineError: 422 `media_unsupported` when it cannot be read.
    """
    command = ["ffprobe", "-v", "error", "-protocol_whitelist", "https,http,tls,tcp,file,crypto",
               *(["-referer", referer] if referer else []),
               "-show_entries", "format=duration:stream=codec_type", "-of", "json", url]
    try:
        result = subprocess.run(command, capture_output=True, text=True, timeout=timeout, check=False)
    except subprocess.TimeoutExpired as error:
        raise EngineError(422, "media_unreachable", "Reading the media took too long", retryable=True) from error
    if result.returncode != 0:
        raise EngineError(422, "media_unsupported", "The media could not be read")
    info = json.loads(result.stdout or "{}")
    has_audio = any(stream.get("codec_type") == "audio" for stream in info.get("streams", []))
    duration = float(info.get("format", {}).get("duration") or 0)
    return {"duration": duration, "has_audio": has_audio}


def extract_pcm(url: str, target: Path, max_seconds: int, timeout: int, referer: str | None = None) -> float:
    """Writes the audio of a media as 16 kHz mono 16-bit PCM.

    :param url: The final address.
    :param target: The file to write.
    :param max_seconds: Longest audio read.
    :param timeout: Seconds before giving up.
    :param referer: Where the engine says it comes from, when the address was reached from another.
    :returns: Seconds of audio written.
    :raises EngineError: When the media has no readable audio or is too long.
    """
    info = probe(url, min(timeout, 120), referer)
    if not info["has_audio"]:
        raise EngineError(422, "media_unsupported", "The media has no audio track")
    if info["duration"] > max_seconds:
        raise EngineError(422, "media_too_long", f"The media is longer than {max_seconds} seconds")
    partial = target.with_suffix(".partial")
    command = ["ffmpeg", "-nostdin", "-v", "error", "-protocol_whitelist", "https,http,tls,tcp,file,crypto",
               *(["-referer", referer] if referer else []),
               "-i", url, "-vn", "-ac", "1", "-ar", str(SAMPLE_RATE), "-t", str(max_seconds),
               "-f", "s16le", "-y", str(partial)]
    try:
        result = subprocess.run(command, capture_output=True, text=True, timeout=timeout, check=False)
    except subprocess.TimeoutExpired as error:
        partial.unlink(missing_ok=True)
        raise EngineError(422, "media_unreachable", "Reading the audio took too long", retryable=True) from error
    if result.returncode != 0:
        partial.unlink(missing_ok=True)
        raise EngineError(422, "media_unsupported", "The audio could not be decoded")
    if partial.stat().st_size < 2:
        partial.unlink(missing_ok=True)
        raise EngineError(422, "media_unsupported", "No audio could be read from the media")
    partial.replace(target)
    return target.stat().st_size / 2 / SAMPLE_RATE


def read_pcm(path: Path) -> np.ndarray:
    """Reads PCM written by :func:`extract_pcm` as float32 samples.

    :param path: The file.
    :returns: The samples, between -1 and 1.
    """
    return np.fromfile(path, dtype="<i2").astype("float32") / 32768.0
