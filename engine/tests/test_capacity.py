from speech_engine.capacity import work_out


def test_slots_follow_the_cores_and_the_memory():
    plan = work_out(cores=32, memory=64 * 1024**3, share=0.8)
    assert plan.threads_per_slot == 4 and plan.slots == 8


def test_memory_bounds_the_slots_when_it_is_short():
    plan = work_out(cores=32, memory=4 * 1024**3, share=0.8)
    assert plan.slots == 1


def test_fixed_values_win():
    plan = work_out(cores=32, memory=64 * 1024**3, share=0.8, slots=3, threads=2, batch=5)
    assert (plan.slots, plan.threads_per_slot, plan.batch_size) == (3, 2, 5)


def test_preparing_runs_apart_and_the_slots_get_the_memory_left():
    plan = work_out(cores=24, memory=8 * 1024**3, share=0.8)
    assert (plan.slots, plan.prepare_slots, plan.downloads) == (4, 1, 4)
    assert work_out(cores=24, memory=7 * 1024**3, share=0.8).slots == 3


def test_there_are_as_many_downloads_as_slots_unless_fixed_and_each_counts_in_the_memory():
    assert work_out(cores=8, memory=64 * 1024**3, share=0.8).downloads == 2
    assert work_out(cores=32, memory=64 * 1024**3, share=0.8, slots=3).downloads == 3
    assert work_out(cores=24, memory=8 * 1024**3, share=0.8, downloads=2).downloads == 2
    assert work_out(cores=24, memory=int(6.9 * 1024**3), share=0.8).slots == 3
    assert work_out(cores=24, memory=int(6.9 * 1024**3), share=0.8, downloads=1).slots == 3
