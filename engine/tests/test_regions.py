import numpy as np

from speech_engine.regions import EnergyDetector, Region, smooth, split, summary
from tests.conftest import SAMPLE_RATE, silence, tone


def test_split_cuts_a_long_region_into_pieces_of_the_maximum():
    assert split(0, 70 * SAMPLE_RATE, 28) == [(0, 28 * SAMPLE_RATE), (28 * SAMPLE_RATE, 56 * SAMPLE_RATE), (56 * SAMPLE_RATE, 70 * SAMPLE_RATE)]


def test_energy_detector_finds_the_sound_between_silences():
    audio = np.concatenate([silence(1), tone(2, 0.5), silence(1), tone(3, 0.05), silence(1)])
    regions = EnergyDetector().regions(audio, 28)
    assert len(regions) == 2
    assert abs(regions[0][0] / SAMPLE_RATE - 1) < 0.15 and abs(regions[0][1] / SAMPLE_RATE - 3) < 0.15
    assert abs((regions[1][1] - regions[1][0]) / SAMPLE_RATE - 3) < 0.25


def test_a_short_region_takes_the_language_both_neighbours_share():
    regions = [Region(0, 10 * SAMPLE_RATE, "es", 0.9), Region(11 * SAMPLE_RATE, 12 * SAMPLE_RATE, "en", 0.6), Region(13 * SAMPLE_RATE, 20 * SAMPLE_RATE, "es", 0.9)]
    assert [region.language for region in smooth(regions, 4)] == ["es", "es", "es"]


def test_a_short_region_takes_the_language_of_its_longer_neighbour():
    regions = [Region(0, 5 * SAMPLE_RATE, "es"), Region(6 * SAMPLE_RATE, 7 * SAMPLE_RATE, "fr"), Region(8 * SAMPLE_RATE, 30 * SAMPLE_RATE, "en")]
    assert [region.language for region in smooth(regions, 4)] == ["es", "en", "en"]


def test_long_regions_keep_their_own_language():
    regions = [Region(0, 10 * SAMPLE_RATE, "es"), Region(11 * SAMPLE_RATE, 20 * SAMPLE_RATE, "en")]
    assert [region.language for region in smooth(regions, 4)] == ["es", "en"]


def test_summary_puts_the_main_language_first_with_shares_and_support():
    regions = [Region(0, 30 * SAMPLE_RATE, "es", 0.9), Region(31 * SAMPLE_RATE, 41 * SAMPLE_RATE, "en", 0.8), Region(42 * SAMPLE_RATE, 44 * SAMPLE_RATE, "eu", 0.7)]
    items = summary(regions, {"es", "en"})
    assert [item["language"] for item in items] == ["es", "en", "eu"]
    assert items[0]["share"] == round(30 / 42, 3)
    assert [item["supported"] for item in items] == [True, True, False]


def test_a_short_region_that_continues_one_neighbour_keeps_its_language():
    regions = [Region(0, 5 * SAMPLE_RATE, "en"), Region(6 * SAMPLE_RATE, 7 * SAMPLE_RATE, "en"), Region(8 * SAMPLE_RATE, 30 * SAMPLE_RATE, "es")]
    assert [region.language for region in smooth(regions, 4)] == ["en", "en", "es"]
