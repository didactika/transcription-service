"""Repetition loops: a decoder that writes one word, or one short phrase, over and over.

A model that decodes greedily can fall into a loop on a stretch of audio and write the same
word hundreds of times. Decoding is deterministic, so decoding the same piece again gives the
same loop. A loop is a run where the same word, or the same group of up to
:data:`MAX_GROUP` words, repeats one right after the other at least `repeats` times; words are
compared without case, accents or punctuation. Real speech repeats too ("bla bla bla"), which
is why the threshold is high.

The search is linear: for each group size it compares every word with the one a group further
on, and a run of matches of length `k` is `(k + size) // size` repetitions of the group.
"""

import unicodedata

from .protocols import Word

MAX_GROUP = 4
"""The longest group of words a loop may repeat."""

MIN_PART_SECONDS = 1.0
"""The shortest part a piece is split into to decode a loop again; a loop that starts closer
than this to an end of its piece splits the piece in the middle instead."""


def normalise(text: str) -> str:
    """A word as it is compared: lowercase, without accents or punctuation.

    :param text: The word as the model wrote it.
    :returns: The comparable form; the stripped text itself when nothing alphanumeric is left.
    """
    decomposed = unicodedata.normalize("NFKD", text.casefold())
    letters = "".join(character for character in decomposed if character.isalnum())
    return letters or text.strip()


def find_loops(words: list[Word], repeats: int) -> list[tuple[int, int]]:
    """The loops among the words of a piece.

    :param words: The timed words of the piece, in order.
    :param repeats: The fewest consecutive repetitions that make a loop; 0 finds none.
    :returns: (first, after-last) word indexes of each loop, in order, without overlaps.
    """
    if repeats < 2 or len(words) < repeats:
        return []
    keys = [normalise(word[2]) for word in words]
    runs: list[tuple[int, int]] = []
    for size in range(1, MAX_GROUP + 1):
        start = None
        for index in range(len(keys) - size + 1):
            same = index + size < len(keys) and keys[index] == keys[index + size]
            if same and start is None:
                start = index
            elif not same and start is not None:
                matches = index - start
                if (matches + size) // size >= repeats:
                    runs.append((start, index + size))
                start = None
    return _merged(runs)


def without(words: list[Word], loops: list[tuple[int, int]]) -> list[Word]:
    """The words of a piece without those of its loops.

    :param words: The words.
    :param loops: (first, after-last) indexes of the loops, in order.
    :returns: The words before, between and after the loops.
    """
    kept, position = [], 0
    for first, last in loops:
        kept.extend(words[position:first])
        position = last
    kept.extend(words[position:])
    return kept


def split_point(words: list[Word], loops: list[tuple[int, int]], seconds: float) -> float:
    """Where to split a piece to decode it again: where its first loop starts, or the middle
    of the piece when that is too close to one of its ends.

    :param words: The words of the piece.
    :param loops: Its loops, in order.
    :param seconds: The length of the piece.
    :returns: Seconds from the start of the piece.
    """
    start = words[loops[0][0]][0]
    if MIN_PART_SECONDS <= start <= seconds - MIN_PART_SECONDS:
        return start
    return seconds / 2


def _merged(runs: list[tuple[int, int]]) -> list[tuple[int, int]]:
    """Runs found with groups of different sizes, joined where they overlap.

    :param runs: (first, after-last) indexes, in any order.
    :returns: The joined runs, in order.
    """
    merged: list[tuple[int, int]] = []
    for first, last in sorted(runs):
        if merged and first < merged[-1][1]:
            merged[-1] = (merged[-1][0], max(merged[-1][1], last))
        else:
            merged.append((first, last))
    return merged
