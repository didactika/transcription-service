"""Shared helpers: synthetic media and a local HTTP server that serves them."""

import io
import threading
import wave
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import numpy as np
import pytest

SAMPLE_RATE = 16000


def tone(seconds: float, amplitude: float, frequency: float = 220.0) -> np.ndarray:
    """A sine tone.

    :param seconds: Its length.
    :param amplitude: Its amplitude, between 0 and 1.
    :param frequency: Its frequency.
    :returns: The samples.
    """
    times = np.arange(int(seconds * SAMPLE_RATE)) / SAMPLE_RATE
    return (amplitude * np.sin(2 * np.pi * frequency * times)).astype("float32")


def silence(seconds: float) -> np.ndarray:
    """Silence of a given length.

    :param seconds: Its length.
    :returns: The samples.
    """
    return np.zeros(int(seconds * SAMPLE_RATE), dtype="float32")


def wav(samples: np.ndarray) -> bytes:
    """Samples as a WAV file.

    :param samples: The samples.
    :returns: The file.
    """
    buffer = io.BytesIO()
    with wave.open(buffer, "wb") as output:
        output.setnchannels(1)
        output.setsampwidth(2)
        output.setframerate(SAMPLE_RATE)
        output.writeframes((np.clip(samples, -1, 1) * 32767).astype("<i2").tobytes())
    return buffer.getvalue()


class MediaServer:
    """Serves files from memory, with redirections and refusals on demand."""

    def __init__(self) -> None:
        self.files: dict[str, bytes] = {}
        self.redirects: dict[str, str] = {}
        self.status: dict[str, int] = {}
        self.referers: dict[str, str] = {}
        server = self

        class Handler(BaseHTTPRequestHandler):
            def log_message(self, *args: object) -> None:
                """Silent."""

            def do_GET(self) -> None:
                if self.path in server.redirects:
                    self.send_response(302)
                    self.send_header("Location", server.redirects[self.path])
                    self.end_headers()
                    return
                if self.path in server.referers and self.headers.get("Referer") != server.referers[self.path]:
                    self.send_response(403)
                    self.send_header("Content-Length", "0")
                    self.end_headers()
                    return
                if self.path in server.status:
                    self.send_response(server.status[self.path])
                    self.send_header("Content-Length", "0")
                    self.end_headers()
                    return
                content = server.files.get(self.path)
                if content is None:
                    self.send_response(404)
                    self.send_header("Content-Length", "0")
                    self.end_headers()
                    return
                start, end = 0, len(content) - 1
                header = self.headers.get("Range")
                if header and header.startswith("bytes="):
                    first, _, last = header[6:].partition("-")
                    start = int(first or 0)
                    end = int(last) if last else end
                    self.send_response(206)
                    self.send_header("Content-Range", f"bytes {start}-{end}/{len(content)}")
                else:
                    self.send_response(200)
                self.send_header("Content-Type", "audio/wav")
                self.send_header("Accept-Ranges", "bytes")
                self.send_header("Content-Length", str(end - start + 1))
                self.end_headers()
                self.wfile.write(content[start:end + 1])

            do_HEAD = do_GET

        self.httpd = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.base = f"http://127.0.0.1:{self.httpd.server_address[1]}"
        threading.Thread(target=self.httpd.serve_forever, daemon=True).start()


@pytest.fixture(scope="session")
def media_server() -> MediaServer:
    """A local server of synthetic media for the whole run."""
    server = MediaServer()
    yield server
    server.httpd.shutdown()
