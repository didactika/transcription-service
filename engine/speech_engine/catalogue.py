"""The catalogue: which models the engine runs and which one transcribes each language.

The engine knows a library of models (`library.py`): Cohere Transcribe, the Whisper family,
Parakeet, Canary and Rumble. Out of it, the configuration picks:

- the main model (`ENGINE_MODEL`), which transcribes every language it knows;
- the model that identifies the language of each region (`ENGINE_LANGUAGE_MODEL`): Cohere
  Transcribe does it itself; next to any other main model it is Whisper tiny, which tells
  languages apart as well as the larger Whisper models in a fraction of their time;
- other models for particular languages (`ENGINE_LANGUAGE_ROUTES`, `de=whisper-large-v3-turbo`).

Only the models picked are loaded. A catalogue file (`MODELS_FILE`) replaces the library,
for a model that is not in it:

    {
      "default": "my-whisper",
      "identifier": "my-whisper",
      "models": [{"name": "my-whisper", "adapter": "whisper",
                  "repository": "Systran/faster-distil-whisper-large-v3",
                  "revision": "c3058b475261292e24a5412e3a7a1a3bfbcb4cc6",
                  "languages": ["en"], "compute_type": "int8", "beam_size": 1,
                  "memory_mb": 1800, "slot_memory_mb": 768}],
      "routing": {}
    }

What is set in the environment wins over what the file says.
"""

import json
from dataclasses import dataclass
from pathlib import Path

from .library import DEFAULT_IDENTIFIER, FAKE_LIBRARY, LIBRARY
from .models.fake import FakeModel
from .protocols import SpeechModel

MEBIBYTE = 1024**2
ADAPTERS = ("cohere", "whisper", "onnx-asr", "prompted", "fake")


@dataclass(frozen=True)
class Selection:
    """The models picked for this engine, before any of them is built."""

    default: str
    identifier: str
    routing: dict[str, str]
    entries: dict[str, dict]

    @property
    def memory_bytes(self) -> int:
        """Memory the weights of every picked model take together.

        :returns: Bytes.
        """
        return sum(int(entry.get("memory_mb", 2048)) for entry in self.entries.values()) * MEBIBYTE

    @property
    def slot_memory_bytes(self) -> int:
        """Memory one transcription takes while it runs, for the hungriest picked model.

        :returns: Bytes.
        """
        return max(int(entry.get("slot_memory_mb", 768)) for entry in self.entries.values()) * MEBIBYTE


def parse_routes(text: str) -> dict[str, str]:
    """Reads `de=whisper-large-v3-turbo,ja=whisper-large-v3-turbo`.

    :param text: The value of `ENGINE_LANGUAGE_ROUTES`.
    :returns: Language to model name.
    :raises ValueError: When an item is not `language=model`.
    """
    routes: dict[str, str] = {}
    for item in (part.strip() for part in text.split(",")):
        if not item:
            continue
        language, separator, model = item.partition("=")
        if not separator or not language.strip() or not model.strip():
            raise ValueError(f"ENGINE_LANGUAGE_ROUTES: '{item}' is not language=model")
        routes[language.strip().lower()] = model.strip()
    return routes


def select(file: str = "", model: str = "", identifier: str = "", routes: dict[str, str] | None = None, use_fake: bool = False) -> Selection:
    """Picks the models of this engine out of the library or of a catalogue file.

    :param file: The catalogue file, or empty for the built-in library.
    :param model: The main model, or empty for the default of the library.
    :param identifier: The model that identifies languages, or empty to work it out.
    :param routes: Language to model, for languages that go to another model.
    :param use_fake: Uses the model without weights; for tests.
    :returns: The selection.
    :raises ValueError: When a name is unknown or an entry is not usable.
    """
    library = FAKE_LIBRARY if use_fake else (json.loads(Path(file).read_text(encoding="utf-8")) if file else LIBRARY)
    known = {entry["name"]: entry for entry in library["models"]}
    for entry in known.values():
        if entry.get("adapter") not in ADAPTERS:
            raise ValueError(f"Unknown adapter {entry.get('adapter')} in the model {entry['name']}; the adapters are {', '.join(ADAPTERS)}")

    def need(name: str, role: str) -> str:
        if name not in known:
            raise ValueError(f"{role} is '{name}', which is not a model of the catalogue. The models are: {', '.join(sorted(known))}")
        return name

    default = need(("" if use_fake else model) or library.get("default") or next(iter(known)), "The main model")
    routing = {language.lower(): need(name, f"The model for {language}") for language, name in (routes or library.get("routing", {})).items()}
    wanted = ("" if use_fake else identifier) or library.get("identifier") or ""
    if not wanted:
        light = DEFAULT_IDENTIFIER in known and known[default]["adapter"] != "cohere"
        wanted = DEFAULT_IDENTIFIER if light or not _identifies(known[default]) else default
    wanted = need(wanted, "The model that identifies languages")
    if not _identifies(known[wanted]):
        raise ValueError(f"The model {wanted} cannot identify languages; set ENGINE_LANGUAGE_MODEL to one that can, such as {DEFAULT_IDENTIFIER}")
    picked = dict.fromkeys([default, wanted, *routing.values()])
    return Selection(default, wanted, routing, {name: known[name] for name in picked})


def _identifies(entry: dict) -> bool:
    return entry["adapter"] not in ("onnx-asr", "prompted")


def _build(entry: dict, model_dir: Path, threads: int, slots: int, batch: int) -> SpeechModel:
    """Builds the model of an entry, without loading its weights.

    :param entry: The entry.
    :param model_dir: Where weights are kept.
    :param threads: Threads per call.
    :param slots: Calls that may run at once.
    :param batch: Pieces a model that groups them itself decodes together.
    :returns: The model.
    """
    name, languages = entry["name"], tuple(code.lower() for code in entry["languages"])
    adapter = entry["adapter"]
    if adapter == "fake":
        return FakeModel(name, languages)
    if adapter == "cohere":
        from .models.cohere import CohereModel

        return CohereModel(name, entry["repository"], entry["revision"], languages, model_dir, threads)
    if adapter == "whisper":
        from .models.whisper import WhisperModel

        return WhisperModel(name, entry["repository"], entry["revision"], languages, model_dir, threads, slots,
                            entry.get("compute_type", "int8"), int(entry.get("beam_size", 1)), batch)
    if adapter == "prompted":
        from .models.prompted import PromptedModel

        return PromptedModel(name, entry["repository"], entry["revision"], languages, model_dir, threads, entry.get("names"))
    from .models.onnx_asr import OnnxAsrModel

    return OnnxAsrModel(name, entry["repository"], entry["revision"], languages, model_dir, threads, entry["model"],
                        entry.get("quantization"), bool(entry.get("takes_language", False)))


@dataclass
class Catalogue:
    """The models of the engine and the model of each language."""

    default: SpeechModel
    identifier: SpeechModel
    models: dict[str, SpeechModel]
    routing: dict[str, str]

    @staticmethod
    def build(selection: Selection, model_dir: Path, threads: int, slots: int = 1, batch: int = 8) -> "Catalogue":
        """Builds the models of a selection.

        :param selection: The models picked.
        :param model_dir: Where weights are kept.
        :param threads: Threads per call.
        :param slots: Calls that may run at once.
        :param batch: Pieces a model that groups them itself decodes together.
        :returns: The catalogue.
        """
        models = {name: _build(entry, model_dir, threads, slots, batch) for name, entry in selection.entries.items()}
        return Catalogue(models[selection.default], models[selection.identifier], models, dict(selection.routing))

    @staticmethod
    def load(file: str, model_dir: Path, threads: int, use_fake: bool = False) -> "Catalogue":
        """Reads a catalogue as it is, with its own default, identifier and routing.

        :param file: The JSON file, or empty for the built-in library.
        :param model_dir: Where weights are kept.
        :param threads: Threads per call.
        :param use_fake: Uses the model without weights; for tests.
        :returns: The catalogue.
        :raises ValueError: When an entry is not usable.
        """
        return Catalogue.build(select(file, use_fake=use_fake), model_dir, threads)

    def supported(self) -> set[str]:
        """Every language the engine transcribes: the ones of the main model and the routed ones.

        :returns: The languages.
        """
        return set(self.default.languages) | set(self.routing)

    def model_for(self, language: str) -> SpeechModel | None:
        """The model that transcribes a language.

        :param language: The language.
        :returns: The model, or None when no model covers it.
        """
        if language in self.routing:
            return self.models[self.routing[language]]
        return self.default if language in self.default.languages else None

    def shares(self) -> dict[str, list[str]]:
        """The languages each model transcribes in this engine: the routed ones go to their
        model, the rest of the main model's stay with it, and a model that only identifies
        languages transcribes none.

        :returns: Model name to its languages, sorted.
        """
        shares: dict[str, list[str]] = {name: [] for name in self.models}
        for language in sorted(self.supported()):
            shares[self.model_for(language).name].append(language)
        return shares

    def identifiable(self) -> tuple[str, ...]:
        """The languages the engine can tell apart on its own: the ones it transcribes that
        the identifying model knows.

        :returns: The languages, sorted.
        """
        return tuple(sorted(self.supported() & set(self.identifier.languages)))
