"""How much work the machine takes at once: slots, threads per slot and batch size.

The figures come from the cores and the memory the container really has (its cgroup
limits, not the host's), unless the configuration fixes them. Every slot runs one batch
of the model at a time with its own team of threads: more slots than cores only make
them wait for each other, and fewer leave cores idle.

Every thread the engine starts is counted against the cores, so that a planned engine never
runs more threads than the container has cores:

- each slot runs its model with `threads_per_slot` threads;
- each analysis lane finds the speech (on one thread) and then the language of each
  region with `analysis_threads` threads;
- each download runs one ffmpeg on one thread.

`slots x threads_per_slot + prepare_slots x analysis_threads + downloads` stays within the
cores: the slots get the cores the analysis lanes and the downloads leave. Threads per slot
fixed by hand only leave room for the analysis lanes: a download mostly waits for the network,
so whoever fixes them may let the downloads share the cores of the slots.
"""

import os
from dataclasses import dataclass
from pathlib import Path
from typing import Optional

CGROUP = Path("/sys/fs/cgroup")
MEMINFO = Path("/proc/meminfo")
MODEL_MEMORY_BYTES = 2 * 1024**3
"""Memory of the weights of a model whose entry does not say it."""
SLOT_MEMORY_BYTES = 768 * 1024**2
"""Memory of one transcription of a model whose entry does not say it."""
DOWNLOAD_MEMORY_BYTES = 64 * 1024**2
"""Memory of one download: ffmpeg and ffprobe reading a medium, measured at 12 MB for audio and
16 MB for a 720p video (their resident memory, with the shared libraries, is 57 MB), with room to spare."""
BASE_THREADS_PER_SLOT = 4
"""Threads a slot is planned with before the cores left are shared out; the batch size follows it."""
MAX_THREADS_PER_SLOT = 8
"""Most threads a slot gets from the cores left: the study found one transcription no faster with more."""
ANALYSIS_THREADS = 2
"""Threads of each analysis lane, for the model that identifies languages."""
DOWNLOAD_THREADS = 1
"""Threads of each download: ffmpeg and ffprobe run with `-threads 1`."""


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
    analysis_threads: int = ANALYSIS_THREADS
    wanted_threads: int = 0
    """The threads per slot the configuration asked for when they had to be cut to fit the cores, else 0."""
    memory_planned_bytes: Optional[int] = None
    """The memory the plan counts on at its peak: the weights, the analysis lanes, the downloads and the slots."""

    @property
    def thread_budget(self) -> dict[str, int]:
        """The threads of every part of the engine and their sum, against the cores.

        :returns: Threads of the slots, of the analysis lanes and of the downloads, their total and the cores.
        """
        slots = self.slots * self.threads_per_slot
        analysis = self.prepare_slots * self.analysis_threads
        downloads = self.downloads * DOWNLOAD_THREADS
        return {"slots": slots, "analysis": analysis, "downloads": downloads, "total": slots + analysis + downloads, "cores": self.cores}

    def describe(self) -> str:
        """One line for the log.

        :returns: The description.
        """
        memory = f"{self.memory_bytes / 1024**3:.1f} GiB" if self.memory_bytes else "unknown memory"
        budget = self.thread_budget
        cut = f" (ENGINE_THREADS_PER_SLOT={self.wanted_threads} cut to fit the cores)" if self.wanted_threads else ""
        over = "; more threads than cores: lower ENGINE_SLOTS, ENGINE_DOWNLOADS or ENGINE_ANALYSIS_THREADS" if budget["slots"] + budget["analysis"] > self.cores else ""
        planned = ""
        if self.memory_planned_bytes and self.memory_budget_bytes:
            beyond = "; more memory than the budget: lower ENGINE_SLOTS or ENGINE_BATCH_SIZE" if self.memory_planned_bytes > self.memory_budget_bytes else ""
            planned = f"; {self.memory_planned_bytes // 1024**2} MiB planned of a budget of {self.memory_budget_bytes // 1024**2} MiB{beyond}"
        return (f"{self.cores} cores, {memory}: {self.slots} slots x {self.threads_per_slot} threads{cut}, batches of {self.batch_size}; "
                f"{self.prepare_slots} preparing x {self.analysis_threads} threads, {self.downloads} downloads x {DOWNLOAD_THREADS} thread; "
                f"{budget['total']} threads for {self.cores} cores{over}{planned}")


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
             downloads: int = 0, analysis_threads: int = ANALYSIS_THREADS, analysis_on_slot_threads: bool = False,
             analysis_bytes: int = 0) -> Plan:
    """The plan for a machine. Fixed values win, except threads per slot that do not fit
    the cores; the rest is worked out.

    The slots are first planned with four threads each, which with the memory left after one
    copy of the models bounds how many fit. The slots only transcribe: preparing a medium runs
    apart, so a download never holds a slot. Each analysis lane takes `analysis_bytes` (the voice
    detector, which reads the audio in chunks, and the model that identifies languages) and
    `analysis_threads` cores, the lanes together never more than a quarter of the cores (at least one thread
    each), each download a little memory and one core for ffmpeg, and the slots get the rest.
    Unless fixed, there are as many downloads as slots, so that a medium can be read for each
    slot while the slots transcribe; each slot then takes its download's memory and core with it.

    Once the slots are known they share out the cores the lanes and the downloads leave, at
    most eight threads each. Threads fixed by hand share the cores the lanes leave, with the
    downloads on top, and are cut to that share when they do not fit.
    The batch size follows the four threads of the first step, or the threads fixed by hand,
    so that more threads never make a slot take more memory.

    :param cores: Cores available.
    :param memory: Memory available, in bytes, if known.
    :param share: Part of the memory the engine may plan for.
    :param slots: Fixed number of slots, or 0.
    :param threads: Fixed threads per slot, or 0.
    :param batch: Fixed batch size, or 0.
    :param model_bytes: Memory the weights of the models take, loaded once.
    :param slot_bytes: Memory one transcription takes at its peak, with the planned batch.
    :param prepare_slots: Media analysed at once, apart from the slots.
    :param downloads: Media downloaded at once, apart from the slots; 0 for as many as slots.
    :param analysis_threads: Threads of each analysis lane, cut to a quarter of the cores for
        every lane together.
    :param analysis_on_slot_threads: Whether the model that identifies languages is a model that
        transcribes and cannot change its threads per call (CTranslate2): an analysis lane then
        runs it with the threads of a slot.
    :param analysis_bytes: Memory one analysis lane takes at its peak; 0 for that of a transcription.
    :returns: The plan.
    """
    budget = int(memory * share) if memory else None
    analysis_threads = max(1, min(analysis_threads, cores // (4 * prepare_slots)))
    base = threads or max(1, min(BASE_THREADS_PER_SLOT, cores))
    lane = base if analysis_on_slot_threads else analysis_threads
    room = cores - prepare_slots * lane - downloads * DOWNLOAD_THREADS
    by_cores = max(1, room // (base + (0 if downloads else DOWNLOAD_THREADS)))
    apart = prepare_slots * (analysis_bytes or slot_bytes) + downloads * DOWNLOAD_MEMORY_BYTES
    per_slot = slot_bytes + (0 if downloads else DOWNLOAD_MEMORY_BYTES)
    by_memory = max(1, (budget - model_bytes - apart) // max(1, per_slot)) if budget else by_cores
    slots = slots or max(1, min(by_cores, by_memory))
    planned = model_bytes + prepare_slots * (analysis_bytes or slot_bytes) + (downloads or slots) * DOWNLOAD_MEMORY_BYTES + slots * slot_bytes
    downloads = downloads or slots
    batch = batch or max(1, min(16, base * 2))
    left = cores - (0 if threads else downloads * DOWNLOAD_THREADS) - (0 if analysis_on_slot_threads else prepare_slots * analysis_threads)
    share_of_left = max(1, left // (slots + (prepare_slots if analysis_on_slot_threads else 0)))
    wanted = 0
    if not threads:
        threads = min(MAX_THREADS_PER_SLOT, share_of_left)
    elif threads > share_of_left:
        wanted, threads = threads, share_of_left
    return Plan(cores, memory, slots, threads, batch, budget, prepare_slots, downloads, threads if analysis_on_slot_threads else analysis_threads, wanted,
                planned)


def plan(share: float, slots: int = 0, threads: int = 0, batch: int = 0, model_bytes: int = MODEL_MEMORY_BYTES, slot_bytes: int = SLOT_MEMORY_BYTES,
         prepare_slots: int = 1, downloads: int = 0, analysis_threads: int = ANALYSIS_THREADS, analysis_on_slot_threads: bool = False,
         analysis_bytes: int = 0) -> Plan:
    """The plan for this machine.

    :param share: Part of the memory the engine may plan for.
    :param slots: Fixed number of slots, or 0.
    :param threads: Fixed threads per slot, or 0.
    :param batch: Fixed batch size, or 0.
    :param model_bytes: Memory the weights of the models take, loaded once.
    :param slot_bytes: Memory one transcription takes while it runs.
    :param prepare_slots: Media analysed at once, apart from the slots.
    :param downloads: Media downloaded at once, apart from the slots; 0 for as many as slots.
    :param analysis_threads: Threads of each analysis lane.
    :param analysis_on_slot_threads: Whether an analysis lane runs with the threads of a slot (see :func:`work_out`).
    :param analysis_bytes: Memory one analysis lane takes at its peak; 0 for that of a transcription.
    :returns: The plan.
    """
    return work_out(available_cores(), memory_limit(), share, slots, threads, batch, model_bytes, slot_bytes, prepare_slots, downloads,
                    analysis_threads, analysis_on_slot_threads, analysis_bytes)
