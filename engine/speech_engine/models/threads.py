"""The threads of PyTorch, call by call.

PyTorch keeps its number of threads per thread of the process: a thread that computes for
the first time takes the number last set anywhere, and keeps its own afterwards. Every
request of the engine runs on a thread of its own, and a model may be used by a slot and by
an analysis lane with different numbers, so every call sets its own before it computes.
"""


def use_threads(torch, count: int) -> None:
    """Gives the calling thread `count` threads of PyTorch for what it computes next.

    Reading the number first settles the one the thread inherits, which PyTorch would
    otherwise set over this one the first time the thread computes.

    :param torch: The `torch` module.
    :param count: Threads.
    """
    torch.get_num_threads()
    torch.set_num_threads(count)


def single_inter_op(torch) -> None:
    """Keeps the pool PyTorch runs independent operations in to one thread: the engine runs
    its models operation after operation, and the pool would otherwise take one thread per
    core of the host.

    :param torch: The `torch` module.
    """
    try:
        torch.set_num_interop_threads(1)
    except RuntimeError:
        pass
