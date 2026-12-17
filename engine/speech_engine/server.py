"""The HTTP interface of the engine, `engine/v1`, for the control plane only.

Every route but `/engine/v1/health` needs `Authorization: Bearer <ENGINE_TOKEN>`. The
engine has no public port: it lives in the internal network of the service. Work whose
client closes the connection is abandoned at once, and what it held is freed.

| Route | What |
|---|---|
| `GET /engine/v1/health` | 200 once the default model is loaded |
| `GET /engine/v1/capacity` | Slots, free slots, threads and the threads of every part against the cores, batch size, memory budget, models |
| `POST /engine/v1/options` | Check the options of a request: `{languages, transcript_mode, region_max_seconds}`; 204, or 422 `option_unsupported` with `allowed` |
| `POST /engine/v1/media` | Prepare a medium: `{url, languages, transcript_mode?, region_max_seconds?}` |
| `POST /engine/v1/media/{id}/windows` | Transcribe regions: `{regions: [{start_ms, end_ms, language}], transcript_mode?}`; answers `{words, models, review}` |

The options are optional: `transcript_mode` is `verbatim` and `region_max_seconds` the setting of
the engine when they are left out. A model that cannot do what is asked is never ignored: the
call is refused with 422 `option_unsupported`, which says in `allowed` what may be sent instead.
| `DELETE /engine/v1/media/{id}` | Release a medium |
| `GET /metrics` | Counters in the Prometheus format |
"""

import hmac
import json
import re
import select
import socket
import threading
import traceback
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from .catalogue import TRANSCRIPT_MODES
from .engine import SpeechEngine
from .errors import EngineError

MAX_BODY = 4 * 1024 * 1024
MEDIA_ROUTE = re.compile(r"^/engine/v1/media/([0-9a-f-]{36})(/windows)?$")


def make_handler(engine: SpeechEngine, ready: threading.Event) -> type[BaseHTTPRequestHandler]:
    """The request handler bound to an engine.

    :param engine: The engine.
    :param ready: Set once the default model is loaded.
    :returns: The handler class.
    """

    class Handler(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"

        def log_message(self, fmt: str, *args: object) -> None:
            """Requests are not logged one by one; the counters say what happened."""

        def do_GET(self) -> None:
            """Health, capacity and metrics."""
            if self.path == "/engine/v1/health":
                self._send(200 if ready.is_set() else 503, {"status": "ok" if ready.is_set() else "loading"})
            elif not self._authorised():
                self._send(401, {"code": "unauthorized", "message": "A valid engine token is required"})
            elif self.path == "/engine/v1/capacity":
                self._send(200, self._capacity())
            elif self.path == "/metrics":
                self._send_text(200, self._metrics())
            else:
                self._send(404, {"code": "not_found", "message": "No such route"})

        def do_POST(self) -> None:
            """Prepare a medium or transcribe its regions."""
            if not self._authorised():
                return self._send(401, {"code": "unauthorized", "message": "A valid engine token is required"})
            try:
                body = self._body()
                if self.path == "/engine/v1/options":
                    engine.catalogue.check(_languages(body), _transcript_mode(body), _region_max_seconds(body))
                    return self._send(204, None)
                if self.path == "/engine/v1/media":
                    url = body.get("url")
                    if not isinstance(url, str):
                        raise EngineError(400, "invalid_request", "url is required and languages must be a list of codes")
                    return self._send(200, engine.prepare(url, _languages(body), self._client_gone, _transcript_mode(body), _region_max_seconds(body)))
                match = MEDIA_ROUTE.match(self.path)
                if match and match.group(2):
                    regions = body.get("regions")
                    if not isinstance(regions, list) or not regions or not all(_valid_region(one) for one in regions):
                        raise EngineError(400, "invalid_request", "regions must be a non-empty list of {start_ms, end_ms, language}")
                    return self._send(200, engine.transcribe(match.group(1), regions, self._client_gone, _transcript_mode(body)))
                self._send(404, {"code": "not_found", "message": "No such route"})
            except EngineError as error:
                self._send_error(error)
            except Exception:
                traceback.print_exc()
                self._send(500, {"code": "engine_error", "message": "The engine failed", "retryable": True})

        def do_DELETE(self) -> None:
            """Release a medium."""
            if not self._authorised():
                return self._send(401, {"code": "unauthorized", "message": "A valid engine token is required"})
            match = MEDIA_ROUTE.match(self.path)
            if not match or match.group(2):
                return self._send(404, {"code": "not_found", "message": "No such route"})
            engine.release(match.group(1))
            self._send(204, None)

        def _client_gone(self) -> bool:
            """Whether the client closed its connection while its request is worked on.

            The request has been read whole, so a readable connection is either the end of
            it (the client went away) or the next request of a client that sends ahead,
            which is not a departure.

            :returns: Whether the client went away.
            """
            try:
                readable, _writable, _failed = select.select([self.connection], [], [], 0)
                return bool(readable) and self.connection.recv(1, socket.MSG_PEEK) == b""
            except (OSError, ValueError):
                return True

        def _authorised(self) -> bool:
            given = self.headers.get("Authorization", "")
            return hmac.compare_digest(given.encode(), f"Bearer {engine.config.token}".encode())

        def _body(self) -> dict:
            length = int(self.headers.get("Content-Length") or 0)
            if length <= 0 or length > MAX_BODY:
                raise EngineError(400, "invalid_request", "The body is missing or too large")
            try:
                body = json.loads(self.rfile.read(length))
            except json.JSONDecodeError as error:
                raise EngineError(400, "invalid_request", "The body is not JSON") from error
            if not isinstance(body, dict):
                raise EngineError(400, "invalid_request", "The body must be an object")
            return body

        def _capacity(self) -> dict:
            plan = engine.plan
            return {
                "device": "cpu",
                "cores": plan.cores,
                "slots": plan.slots,
                "slots_free": engine.slots.free,
                "prepare_slots": plan.prepare_slots,
                "prepare_slots_free": engine.preparing.free,
                "downloads": plan.downloads,
                "downloads_free": engine.downloads.free,
                "threads_per_slot": plan.threads_per_slot,
                "analysis_threads": plan.analysis_threads,
                "thread_budget": plan.thread_budget,
                "batch_size": plan.batch_size,
                "memory_budget_bytes": plan.memory_budget_bytes,
                "media_prepared": engine.cache.count(),
                "model": engine.catalogue.default.name,
                "language_model": engine.catalogue.identifier.name,
                "language_routes": dict(engine.catalogue.routing),
                "models": [{"name": name, "languages": languages} for name, languages in engine.catalogue.shares().items()],
            }

        def _metrics(self) -> str:
            counters = engine.counters
            lines = [
                f"speech_engine_media_prepared_total {counters.prepared}",
                f"speech_engine_windows_total {counters.windows}",
                f"speech_engine_refused_full_total {counters.refused_full}",
                f"speech_engine_failures_total {counters.failed}",
                f"speech_engine_abandoned_total {counters.abandoned}",
                f"speech_engine_audio_seconds_total {counters.audio_seconds:.1f}",
                f"speech_engine_speech_seconds_total {counters.speech_seconds:.1f}",
                f"speech_engine_compute_seconds_total {counters.compute_seconds:.1f}",
                f"speech_engine_loops_found_total {counters.loops_found}",
                f"speech_engine_loops_recovered_total {counters.loops_recovered}",
                f"speech_engine_loops_cut_total {counters.loops_cut}",
                f"speech_engine_slots {engine.plan.slots}",
                f"speech_engine_slots_free {engine.slots.free}",
                f"speech_engine_prepare_slots_free {engine.preparing.free}",
                f"speech_engine_downloads_free {engine.downloads.free}",
                f"speech_engine_media_cached {engine.cache.count()}",
            ]
            return "\n".join(lines) + "\n"

        def _send_error(self, error: EngineError) -> None:
            extra = {"Retry-After": "2"} if error.status == 429 else {}
            allowed = {"allowed": error.allowed} if error.allowed is not None else {}
            self._send(error.status, {"code": error.code, "message": error.message, "retryable": error.retryable, **allowed}, extra)

        def _send(self, status: int, body: object, headers: dict | None = None) -> None:
            data = b"" if body is None else json.dumps(body).encode("utf-8")
            try:
                self.send_response(status)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(data)))
                for name, value in (headers or {}).items():
                    self.send_header(name, value)
                self.end_headers()
                self.wfile.write(data)
            except (BrokenPipeError, ConnectionResetError):
                pass

        def _send_text(self, status: int, text: str) -> None:
            data = text.encode("utf-8")
            self.send_response(status)
            self.send_header("Content-Type", "text/plain; version=0.0.4")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

    return Handler


def _languages(body: dict) -> list[str]:
    """The `languages` of a body.

    :param body: The body.
    :returns: The codes; empty when they are left out.
    :raises EngineError: 400 when they are not a list of codes.
    """
    languages = body.get("languages") or []
    if not isinstance(languages, list) or not all(isinstance(one, str) for one in languages):
        raise EngineError(400, "invalid_request", "url is required and languages must be a list of codes")
    return languages


def _transcript_mode(body: dict) -> str:
    """The `transcript_mode` of a body.

    :param body: The body.
    :returns: The style; `verbatim` when it is left out.
    :raises EngineError: 400 when it is not one of the styles.
    """
    mode = body.get("transcript_mode", "verbatim")
    if mode not in TRANSCRIPT_MODES:
        raise EngineError(400, "invalid_request", f"transcript_mode must be one of {', '.join(TRANSCRIPT_MODES)}")
    return mode


def _region_max_seconds(body: dict) -> float | None:
    """The `region_max_seconds` of a body.

    :param body: The body.
    :returns: The seconds, or None when it is left out.
    :raises EngineError: 400 when it is not a number.
    """
    seconds = body.get("region_max_seconds")
    if seconds is None:
        return None
    if isinstance(seconds, bool) or not isinstance(seconds, (int, float)):
        raise EngineError(400, "invalid_request", "region_max_seconds must be a number of seconds")
    return float(seconds)


def _valid_region(region: object) -> bool:
    """Whether a region of a window request is well formed.

    :param region: The region.
    :returns: Whether it has integer bounds in order and a language.
    """
    return (isinstance(region, dict) and isinstance(region.get("start_ms"), int) and isinstance(region.get("end_ms"), int)
            and 0 <= region["start_ms"] < region["end_ms"] and isinstance(region.get("language"), str))


def serve(engine: SpeechEngine, ready: threading.Event) -> ThreadingHTTPServer:
    """Builds the server of an engine, not yet serving.

    :param engine: The engine.
    :param ready: Set once the default model is loaded.
    :returns: The server.
    """
    server = ThreadingHTTPServer(("0.0.0.0", engine.config.port), make_handler(engine, ready))
    server.daemon_threads = True
    return server
