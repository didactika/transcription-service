"""Admission control."""

import time

import pytest

from speech_engine.admission import Slots
from speech_engine.errors import EngineError


def test_a_wait_whose_caller_went_away_gives_up_at_once() -> None:
    slots = Slots(1)
    with slots.take():
        begun = time.monotonic()
        with pytest.raises(EngineError) as error:
            with slots.wait(60, cancelled=lambda: time.monotonic() - begun > 0.3):
                pass
        assert error.value.code == "client_gone"
        assert time.monotonic() - begun < 1.5
        with pytest.raises(EngineError) as full:
            with slots.wait(0.3, cancelled=lambda: False):
                pass
        assert full.value.code == "engine_full"
    assert slots.free == 1
    with slots.wait(1, cancelled=lambda: False):
        assert slots.free == 0
    assert slots.free == 1
