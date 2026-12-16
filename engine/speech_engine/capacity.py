"""How much work the machine takes at once: slots, threads per slot and batch size.

The figures come from the cores and the memory the container really has (its cgroup
limits, not the host's), unless the configuration fixes them. Every slot runs one batch
of the model at a time with its own team of threads: more slots than cores only make
them wait for each other, and fewer leave cores idle.
"""

import os
from dataclasses import dataclass
from pathlib import Path
from typing import Optional

CGROUP = Path("/sys/fs/cgroup")
MEMINFO = Path("/proc/meminfo")
MODEL_MEMORY_BYTES = 2 * 1024**3
SLOT_MEMORY_BYTES = 768 * 1024**2
DOWNLOAD_MEMORY_BYTES = 128 * 1024**2


@dataclass(frozen=True)
class Plan:
    """How the engine uses the machine."""

    cores: int
    memory_bytes: Optional[int]
    slots: int
    threads_per_slot: int
    batch_size: int
    memory_budget_bytes: Optional[int]
    prepare_slots: int = 1
    downloads: int = 2

    def describe(self) -> str:
        """One line for the log.

        :returns: The description.
        """
        memory = f"{self.memory_bytes / 1024**3:.1f} GiB" if self.memory_bytes else "unknown memory"
        return (f"{self.cores} cores, {memory}: {self.slots} slots x {self.threads_per_slot} threads, batches of {self.batch_size}; "
                f"{self.prepare_slots} preparing, {self.downloads} downloads")


def _read(path: Path) -> Optional[str]:
    try:
        return path.read_text(encoding="utf-8").strip()
    except OSError:
        return None


def available_cores(cgroup: Path = CGROUP) -> int:
    """Cores the container may use: its CPU quota when it has one, else the host's.

    :param cgroup: Root of the cgroup file system.
    :returns: Whole cores, at least one.
    """
    quota = _read(cgroup / "cpu.max")
    if quota and not quota.startswith("max"):
        limit, period = quota.split()
        return max(1, int(int(limit) / int(period)))
    return max(1, len(os.sched_getaffinity(0)) if hasattr(os, "sched_getaffinity") else os.cpu_count() or 1)


def memory_limit(cgroup: Path = CGROUP, meminfo: Path = MEMINFO) -> Optional[int]:
    """Memory the container may use: its limit when it has one, else the host's total.

    :param cgroup: Root of the cgroup file system.
    :param meminfo: The kernel's memory summary.
    :returns: Bytes, or None when it cannot be read.
    """
    limit = _read(cgroup / "memory.max")
    if limit and limit != "max":
        return int(limit)
    info = _read(meminfo)
    if info:
        for line in info.splitlines():
            if line.startswith("MemTotal:"):
                return int(line.split()[1]) * 1024
    return None


def work_out(cores: int, memory: Optional[int], share: float, slots: int = 0, threads: int = 0, batch: int = 0,
             model_bytes: int = MODEL_MEMORY_BYTES, slot_bytes: int = SLOT_MEMORY_BYTES, prepare_slots: int = 1,
             downloads: int = 0) -> Plan:
    """The plan for a machine. Fixed values win; the rest is worked out.

    About four threads per slot keep a CPU model busy without the slots fighting for
    caches; the memory left after one copy of the model bounds how many slots fit. The
    slots only transcribe: preparing a medium runs apart, so a download never holds a slot.
    Each preparing lane takes the memory of a slot (the whole audio and the models that find
    the speech and its language), each download a little for ffmpeg, and the slots get the rest.
    Unless fixed, there are as many downloads as slots, so that a medium can be read for each
    slot while the slots transcribe; each slot then takes its download's memory with it.

    :param cores: Cores available.
    :param memory: Memory available, in bytes, if known.
    :param share: Part of the memory the engine may plan for.
    :param slots: Fixed number of slots, or 0.
    :param threads: Fixed threads per slot, or 0.
    :param batch: Fixed batch size, or 0.
    :param model_bytes: Memory the weights of the models take, loaded once.
    :param slot_bytes: Memory one transcription takes while it runs.
    :param prepare_slots: Media analysed at once, apart from the slots.
    :param downloads: Media downloaded at once, apart from the slots; 0 for as many as slots.
    :returns: The plan.
    """
    budget = int(memory * share) if memory else None
    threads = threads or max(1, min(4, cores))
    by_cores = max(1, cores // threads)
    apart = prepare_slots * slot_bytes + downloads * DOWNLOAD_MEMORY_BYTES
    per_slot = slot_bytes + (0 if downloads else DOWNLOAD_MEMORY_BYTES)
    by_memory = max(1, (budget - model_bytes - apart) // max(1, per_slot)) if budget else by_cores
    slots = slots or max(1, min(by_cores, by_memory))
    downloads = downloads or slots
    batch = batch or max(1, min(16, threads * 2))
    return Plan(cores, memory, slots, threads, batch, budget, prepare_slots, downloads)


def plan(share: float, slots: int = 0, threads: int = 0, batch: int = 0, model_bytes: int = MODEL_MEMORY_BYTES, slot_bytes: int = SLOT_MEMORY_BYTES,
         prepare_slots: int = 1, downloads: int = 0) -> Plan:
    """The plan for this machine.

    :param share: Part of the memory the engine may plan for.
    :param slots: Fixed number of slots, or 0.
    :param threads: Fixed threads per slot, or 0.
    :param batch: Fixed batch size, or 0.
    :param model_bytes: Memory the weights of the models take, loaded once.
    :param slot_bytes: Memory one transcription takes while it runs.
    :param prepare_slots: Media analysed at once, apart from the slots.
    :param downloads: Media downloaded at once, apart from the slots; 0 for as many as slots.
    :returns: The plan.
    """
    return work_out(available_cores(), memory_limit(), share, slots, threads, batch, model_bytes, slot_bytes, prepare_slots, downloads)
