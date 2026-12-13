"""Helpers every model shares to turn what it writes into timed words."""

import re

from ..protocols import Word


def spread(text: str, seconds: float) -> list[Word]:
    """Words without timings, spread over the piece by their length.

    :param text: The text of the piece.
    :param seconds: Its length.
    :returns: The words.
    """
    tokens = (text or "").split()
    total = sum(len(token) + 1 for token in tokens) or 1
    words, position = [], 0
    for token in tokens:
        start = seconds * position / total
        position += len(token) + 1
        words.append((start, seconds * position / total, token))
    return words


def clean(words: list[Word]) -> list[Word]:
    """Collapses runs of dots and drops the full stop the model adds where a piece ends in
    the middle of a sentence.

    :param words: The words of a piece.
    :returns: The cleaned words.
    """
    cleaned = [(start, end, re.sub(r"\.{3,}", "...", text)) for start, end, text in words if text]
    result = []
    for index, (start, end, text) in enumerate(cleaned):
        following = cleaned[index + 1] if index + 1 < len(cleaned) else None
        if following and text.endswith(".") and following[2][:1].islower() and following[0] - end < 1.5:
            text = text.rstrip(".")
        if text:
            result.append((start, end, text))
    return result


def from_tokens(tokens: list[str], starts: list[float], seconds: float) -> list[Word]:
    """Words from the tokens of a model that times each token but not each word.

    A token that starts with a space starts a word; a word ends where the next one starts,
    never later than 1.2 s after it began.

    :param tokens: The tokens, in order.
    :param starts: When each token starts, in seconds from the start of the piece.
    :param seconds: The length of the piece.
    :returns: The words.
    """
    words: list[list] = []
    fresh = True
    for token, start in zip(tokens, starts):
        if token.strip() == "":
            fresh = True
            continue
        if token.startswith((" ", "▁")) or fresh or not words:
            words.append([float(start), float(start), token.strip(" ▁")])
        else:
            words[-1][2] += token
        fresh = False
    timed = []
    for index, (start, _end, text) in enumerate(words):
        following = words[index + 1][0] if index + 1 < len(words) else seconds
        timed.append((start, max(start + 0.15, min(following, start + 1.2)), text))
    return [word for word in timed if word[2]]
