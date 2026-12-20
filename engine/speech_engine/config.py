"""Configuration of the engine, read once from the environment and checked at start-up."""

import os
from dataclasses import dataclass, field
from pathlib import Path


def _integer(name: str, default: int, minimum: int = 0) -> int:
    """An integer variable, with its default and a lower bound.

    :param name: The variable.
    :param default: The value when it is not set.
    :param minimum: The smallest value accepted.
    :returns: The value.
    :raises ValueError: When it is not an integer or is below the minimum.
    """
    raw = os.environ.get(name, "").strip()
    value = int(raw) if raw else default
    if value < minimum:
        raise ValueError(f"{name} must be at least {minimum}")
    return value


def _decimal(name: str, default: float, minimum: float = 0.0) -> float:
    """A decimal variable, with its default and a lower bound.

    :param name: The variable.
    :param default: The value when it is not set.
    :param minimum: The smallest value accepted.
    :returns: The value.
    :raises ValueError: When it is not a number or is below the minimum.
    """
    raw = os.environ.get(name, "").strip()
    value = float(raw) if raw else default
    if value < minimum:
        raise ValueError(f"{name} must be at least {minimum}")
    return value


def _list(name: str) -> tuple[str, ...]:
    """A comma-separated list variable, without blanks.

    :param name: The variable.
    :returns: The items, lowercased.
    """
    return tuple(item.strip().lower() for item in os.environ.get(name, "").split(",") if item.strip())


@dataclass(frozen=True)
class EngineConfig:
    """Everything the engine reads from its environment."""

    port: int = 8090
    token: str = ""
    cache_dir: Path = Path("/tmp/speech-engine")
    allowed_hosts: tuple[str, ...] = ()
    allow_private_networks: bool = False
    max_media_bytes: int = 20 * 1024**3
    max_media_seconds: int = 12 * 3600
    media_timeout_seconds: int = 3600
    media_timeout_per_second: float = 0.25
    media_timeout_margin_seconds: int = 120
    cache_ttl_seconds: int = 6 * 3600
    catalogue_file: str = ""
    model_dir: Path = Path("./models")
    model: str = "fake"
    language_model: str = ""
    language_routes: str = ""
    language_candidates: tuple[str, ...] = ()
    slots: int = 0
    prepare_slots: int = 1
    analysis_threads: int = 2
    downloads: int = 0
    threads_per_slot: int = 0
    batch_size: int = 0
    memory_share: float = 0.9
    language_min_span_seconds: float = 4.0
    language_sample_seconds: float = 10.0
    region_max_seconds: float = 28.0
    loop_repeats: int = 10
    extra: dict = field(default_factory=dict)

    @staticmethod
    def from_environment() -> "EngineConfig":
        """Reads the configuration.

        :returns: The configuration.
        :raises ValueError: When a variable is not usable.
        """
        token = os.environ.get("ENGINE_TOKEN", "")
        token_file = os.environ.get("ENGINE_TOKEN_FILE", "")
        if token_file:
            token = Path(token_file).read_text(encoding="utf-8").strip()
        if len(token) < 32:
            raise ValueError("ENGINE_TOKEN (or ENGINE_TOKEN_FILE) must hold at least 32 characters")
        return EngineConfig(
            port=_integer("ENGINE_PORT", 8090, 1),
            token=token,
            cache_dir=Path(os.environ.get("ENGINE_CACHE_DIR", "/tmp/speech-engine")),
            allowed_hosts=_list("MEDIA_ALLOWED_HOSTS"),
            allow_private_networks=os.environ.get("ALLOW_PRIVATE_NETWORKS", "false").lower() == "true",
            max_media_bytes=_integer("MEDIA_MAX_BYTES", 20 * 1024**3, 1),
            max_media_seconds=_integer("MAX_MEDIA_SECONDS", 12 * 3600, 1),
            media_timeout_seconds=_integer("MEDIA_TIMEOUT_SECONDS", 3600, 1),
            media_timeout_per_second=_decimal("MEDIA_TIMEOUT_PER_SECOND", 0.25, 0.0),
            media_timeout_margin_seconds=_integer("MEDIA_TIMEOUT_MARGIN_SECONDS", 120, 1),
            cache_ttl_seconds=_integer("ENGINE_CACHE_TTL_SECONDS", 6 * 3600, 60),
            catalogue_file=os.environ.get("MODELS_FILE", ""),
            model_dir=Path(os.environ.get("MODEL_DIR", "./models")),
            model=os.environ.get("ENGINE_MODEL", "").strip(),
            language_model=os.environ.get("ENGINE_LANGUAGE_MODEL", "").strip(),
            language_routes=os.environ.get("ENGINE_LANGUAGE_ROUTES", "").strip(),
            language_candidates=tuple(dict.fromkeys(_list("LANGUAGE_CANDIDATES"))),
            slots=_integer("ENGINE_SLOTS", 0),
            prepare_slots=_integer("ENGINE_PREPARE_SLOTS", 1, 1),
            analysis_threads=_integer("ENGINE_ANALYSIS_THREADS", 2, 1),
            downloads=_integer("ENGINE_DOWNLOADS", 0),
            threads_per_slot=_integer("ENGINE_THREADS_PER_SLOT", 0),
            batch_size=_integer("ENGINE_BATCH_SIZE", 0),
            memory_share=_decimal("ENGINE_MEMORY_SHARE", 0.9, 0.1),
            language_min_span_seconds=_decimal("LANGUAGE_MIN_SPAN_SECONDS", 4.0),
            language_sample_seconds=_decimal("LANGUAGE_SAMPLE_SECONDS", 10.0, 1.0),
            region_max_seconds=_decimal("REGION_MAX_SECONDS", 28.0, 1.0),
            loop_repeats=_loop_repeats(),
        )


def _loop_repeats() -> int:
    """`ENGINE_LOOP_REPEATS`: the fewest consecutive repetitions of a word, or of a group of up
    to four words, that make a repetition loop; 0 turns the search off.

    :returns: The value, 10 by default.
    :raises ValueError: When it is 1, which would take every word for a loop.
    """
    value = _integer("ENGINE_LOOP_REPEATS", 10)
    if value == 1:
        raise ValueError("ENGINE_LOOP_REPEATS must be 0, to turn the search off, or at least 2")
    return value
