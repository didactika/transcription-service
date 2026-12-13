"""Where the weights of a model live and how they get there.

Every model is kept in `MODEL_DIR/<name>`, fetched once from its Hugging Face repository
at an exact revision, so that every deployment runs the same weights. A folder that
already holds that revision is used as it is and nothing is asked of the network, which
is how an image or a volume with the weights inside runs without access to the outside.
"""

from pathlib import Path

MARK = ".revision"


def fetch(repository: str, revision: str, folder: Path, patterns: list[str] | None = None) -> Path:
    """Makes sure the weights of a model are in its folder.

    :param repository: Hugging Face repository.
    :param revision: Exact revision.
    :param folder: Where the weights are kept.
    :param patterns: Files to fetch, as glob patterns; every file when omitted.
    :returns: The folder.
    """
    mark = folder / MARK
    if mark.exists() and mark.read_text(encoding="utf-8").strip() == revision:
        return folder
    from huggingface_hub import snapshot_download

    snapshot_download(repository, revision=revision, local_dir=folder, allow_patterns=patterns)
    mark.write_text(revision, encoding="utf-8")
    return folder
