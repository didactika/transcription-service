import itertools

import pytest

from speech_engine.capacity import MAX_THREADS_PER_SLOT, work_out

GIB = 1024**3
COHERE = {"model_bytes": 2048 * 1024**2, "slot_bytes": 1280 * 1024**2, "analysis_bytes": 768 * 1024**2}


def test_slots_follow_the_cores_and_the_memory():
    plan = work_out(cores=32, memory=64 * GIB, share=0.8)
    assert (plan.slots, plan.threads_per_slot, plan.downloads, plan.analysis_threads) == (6, 4, 6, 2)
    assert plan.thread_budget == {"slots": 24, "analysis": 2, "downloads": 6, "total": 32, "cores": 32}


def test_memory_bounds_the_slots_when_it_is_short():
    plan = work_out(cores=32, memory=4 * GIB, share=0.8)
    assert plan.slots == 1


def test_fixed_values_win():
    plan = work_out(cores=32, memory=64 * GIB, share=0.8, slots=3, threads=2, batch=5)
    assert (plan.slots, plan.threads_per_slot, plan.batch_size, plan.wanted_threads) == (3, 2, 5, 0)


def test_preparing_runs_apart_and_the_slots_get_the_memory_left():
    plan = work_out(cores=24, memory=8 * GIB, share=0.8)
    assert (plan.slots, plan.prepare_slots, plan.downloads) == (4, 1, 4)
    assert work_out(cores=24, memory=7 * GIB, share=0.8).slots == 3


def test_there_are_as_many_downloads_as_slots_unless_fixed_and_each_counts_in_the_memory():
    assert work_out(cores=8, memory=64 * GIB, share=0.8).downloads == 1
    assert work_out(cores=32, memory=64 * GIB, share=0.8, slots=3).downloads == 3
    assert work_out(cores=24, memory=8 * GIB, share=0.8, downloads=2).downloads == 2
    assert work_out(cores=24, memory=int(6.9 * GIB), share=0.8).slots == 3
    assert work_out(cores=24, memory=int(6.9 * GIB), share=0.8, downloads=1).slots == 3


def test_the_production_container_of_20_cores_and_6_gib_uses_every_core_once():
    plan = work_out(cores=20, memory=6 * GIB, share=0.9, **COHERE)
    assert (plan.slots, plan.threads_per_slot, plan.batch_size) == (2, 8, 8)
    assert (plan.prepare_slots, plan.analysis_threads, plan.downloads) == (1, 2, 2)
    assert plan.thread_budget == {"slots": 16, "analysis": 2, "downloads": 2, "total": 20, "cores": 20}
    assert plan.describe() == ("20 cores, 6.0 GiB: 2 slots x 8 threads, batches of 8; 1 preparing x 2 threads, 2 downloads x 1 thread; "
                               "20 threads for 20 cores; 5504 MiB planned of a budget of 5529 MiB")


def test_a_third_slot_of_the_default_model_never_fits_in_6_gib_and_does_in_8_gib():
    assert work_out(cores=20, memory=6 * GIB, share=0.95, **COHERE).slots == 2
    assert work_out(cores=20, memory=8 * GIB, share=0.9, **COHERE).slots == 3


def test_an_analysis_lane_takes_its_own_memory_or_that_of_a_transcription():
    lean = work_out(cores=32, memory=6 * GIB, share=0.9, model_bytes=2048 * 1024**2, slot_bytes=1280 * 1024**2, analysis_bytes=256 * 1024**2)
    heavy = work_out(cores=32, memory=6 * GIB, share=0.9, model_bytes=2048 * 1024**2, slot_bytes=1280 * 1024**2)
    assert (lean.slots, heavy.slots) == (2, 1)
    assert lean.memory_planned_bytes == (2048 + 256 + 2 * 64 + 2 * 1280) * 1024**2


def test_slots_fixed_beyond_the_memory_are_told_in_the_log():
    plan = work_out(cores=20, memory=6 * GIB, share=0.9, slots=3, threads=6, batch=8, downloads=1, analysis_threads=1, **COHERE)
    assert "more memory than the budget" in plan.describe()


def test_the_slots_get_the_cores_the_analysis_and_the_downloads_leave():
    plan = work_out(cores=16, memory=64 * GIB, share=0.8, analysis_threads=4)
    assert plan.thread_budget["analysis"] == 4 and plan.thread_budget["total"] <= 16
    assert plan.slots * plan.threads_per_slot == 16 - 4 - plan.downloads


def test_a_slot_gets_at_most_eight_threads_and_the_batch_does_not_grow_with_them():
    plan = work_out(cores=64, memory=8 * GIB, share=0.8, **COHERE)
    assert plan.threads_per_slot == MAX_THREADS_PER_SLOT and plan.batch_size == 8


def test_threads_fixed_by_hand_are_cut_to_fit_the_cores():
    plan = work_out(cores=20, memory=64 * GIB, share=0.8, slots=4, threads=8)
    assert (plan.threads_per_slot, plan.wanted_threads, plan.downloads) == (4, 8, 4)
    assert plan.thread_budget["slots"] + plan.thread_budget["analysis"] <= 20
    assert "ENGINE_THREADS_PER_SLOT=8 cut to fit the cores" in plan.describe()


def test_threads_fixed_by_hand_let_the_downloads_share_the_cores_of_the_slots():
    plan = work_out(cores=20, memory=6 * GIB, share=0.9, slots=2, threads=8, batch=8, analysis_threads=4, **COHERE)
    assert (plan.threads_per_slot, plan.wanted_threads) == (8, 0)
    assert plan.thread_budget == {"slots": 16, "analysis": 4, "downloads": 2, "total": 22, "cores": 20}
    assert "more threads than cores" not in plan.describe() and "more memory than the budget" not in plan.describe()
    assert work_out(cores=20, memory=6 * GIB, share=0.9, analysis_threads=4, **COHERE).threads_per_slot == 7


def test_a_ctranslate2_identifier_that_also_transcribes_runs_the_analysis_with_the_threads_of_a_slot():
    plan = work_out(cores=20, memory=64 * GIB, share=0.8, analysis_on_slot_threads=True)
    assert plan.analysis_threads == plan.threads_per_slot
    assert plan.thread_budget["total"] <= 20


def test_values_fixed_beyond_the_cores_are_told_in_the_log():
    plan = work_out(cores=4, memory=64 * GIB, share=0.8, slots=4, downloads=4)
    assert plan.thread_budget["total"] > 4 and "more threads than cores" in plan.describe()


@pytest.mark.parametrize(("cores", "gib", "shared"), list(itertools.product([4, 6, 8, 12, 16, 20, 24, 30, 32, 64], [3, 6, 8, 16, 64], [False, True])))
def test_a_planned_engine_never_runs_more_threads_than_cores(cores: int, gib: int, shared: bool):
    plan = work_out(cores=cores, memory=gib * GIB, share=0.8, analysis_on_slot_threads=shared, **COHERE)
    assert plan.thread_budget["total"] <= cores
    assert plan.downloads == plan.slots and plan.threads_per_slot >= 1


def test_the_analysis_lanes_take_at_most_a_quarter_of_a_small_container():
    plan = work_out(cores=4, memory=16 * GIB, share=0.8, **COHERE)
    assert (plan.slots, plan.threads_per_slot, plan.analysis_threads, plan.downloads) == (1, 2, 1, 1)
    assert plan.thread_budget["total"] == 4
    assert work_out(cores=8, memory=16 * GIB, share=0.8, **COHERE).analysis_threads == 2


def test_the_operating_point_of_the_study_keeps_six_threads_with_one_download_and_one_analysis_thread():
    plan = work_out(cores=20, memory=8 * GIB, share=0.8, slots=3, threads=6, batch=4, downloads=1, analysis_threads=1, **COHERE)
    assert (plan.slots, plan.threads_per_slot, plan.wanted_threads, plan.thread_budget["total"]) == (3, 6, 0, 20)
    assert work_out(cores=20, memory=8 * GIB, share=0.8, slots=3, threads=6, batch=4, **COHERE).thread_budget["total"] == 23
