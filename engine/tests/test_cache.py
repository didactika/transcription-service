"""The media cache."""

from pathlib import Path

from speech_engine.cache import MediaCache


def test_a_new_cache_deletes_what_a_previous_process_left(tmp_path: Path) -> None:
    """Media written before a restart cannot be used again, so they go at once."""
    (tmp_path / "0b0e7c2a-1111-4c2e-9f00-000000000001.pcm").write_bytes(b"\x00" * 64)
    (tmp_path / "0b0e7c2a-1111-4c2e-9f00-000000000002.partial").write_bytes(b"\x00" * 64)
    (tmp_path / "leftover").mkdir()
    (tmp_path / "leftover" / "chunk").write_bytes(b"\x00")

    cache = MediaCache(tmp_path, ttl_seconds=3600)

    assert list(tmp_path.iterdir()) == []
    assert cache.count() == 0
