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
                  "memory_mb": 1800, "slot_memory_mb": 768, "analysis_memory_mb": 512}],
      "routing": {}
    }

What is set in the environment wins over what the file says.

Every entry declares the transcript styles its model writes (`transcript_modes`) and the
longest piece it hears in one clip (`clip_seconds`); see the library. The catalogue checks the
options of a request against the models that will transcribe it and refuses, with
`option_unsupported`, what one of them cannot do.
"""

import json
from dataclasses import dataclass
from pathlib import Path

from .errors import EngineError
from .library import DEFAULT_IDENTIFIER, FAKE_LIBRARY, LIBRARY
from .models.fake import FakeModel
from .protocols import SpeechModel

MEBIBYTE = 1024**2
ADAPTERS = ("cohere", "whisper", "onnx-asr", "prompted", "fake")
TRANSCRIPT_MODES = ("verbatim", "clean")
"""Every transcript style a request may ask for."""
ADAPTER_MODES = {"cohere": ("verbatim", "clean"), "fake": ("verbatim", "clean")}
"""The styles each adapter can ask its model for; `verbatim` only for the adapters not here."""
DEFAULT_CLIP_SECONDS = 30.0
"""The clip of an entry that does not declare its own."""
REGION_MIN_SECONDS = 1.0
"""The shortest `region_max_seconds` a request may set, the same as `REGION_MAX_SECONDS`."""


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

    @property
    def analysis_memory_bytes(self) -> int:
        """Memory one analysis lane takes at its peak: `analysis_memory_mb` of the model that
        identifies languages, or the memory of one transcription when its entry does not say it.

        :returns: Bytes.
        """
        figure = self.entries[self.identifier].get("analysis_memory_mb")
        return int(figure) * MEBIBYTE if figure else self.slot_memory_bytes

    @property
    def transcribers(self) -> set[str]:
        """The models that transcribe: the main one and every routed one.

        :returns: Their names.
        """
        return {self.default, *self.routing.values()}

    @property
    def analysis_on_slot_threads(self) -> bool:
        """Whether the model that identifies languages also transcribes and runs on
        CTranslate2, whose threads are fixed when it loads: an analysis lane then runs it with
        the threads of a slot, and the plan counts them so.

        :returns: Whether it does.
        """
        return self.identifier in self.transcribers and self.entries[self.identifier].get("adapter") == "whisper"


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
        _check_declarations(entry)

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


def _check_declarations(entry: dict) -> None:
    """Checks what an entry declares a request may ask of its model.

    :param entry: The entry.
    :raises ValueError: When it declares a style its adapter cannot ask for, leaves `verbatim`
        out, or declares a clip shorter than the shortest region.
    """
    modes = entry.get("transcript_modes", ["verbatim"])
    possible = ADAPTER_MODES.get(entry["adapter"], ("verbatim",))
    if not isinstance(modes, list) or "verbatim" not in modes or any(mode not in possible for mode in modes):
        raise ValueError(f"The model {entry['name']} declares transcript_modes {modes}; its adapter writes {', '.join(possible)}, verbatim always among them")
    if float(entry.get("clip_seconds", DEFAULT_CLIP_SECONDS)) < REGION_MIN_SECONDS:
        raise ValueError(f"The model {entry['name']} declares clip_seconds below {REGION_MIN_SECONDS:g}")


def _identifies(entry: dict) -> bool:
    return entry["adapter"] not in ("onnx-asr", "prompted")


@dataclass(frozen=True)
class Threads:
    """The threads a model is given: per call of each use, and how many calls of each run at once."""

    slot: int
    """Threads of a call that transcribes."""
    slots: int
    """Calls that transcribe at once."""
    analysis: int
    """Threads of a call that identifies languages."""
    lanes: int
    """Calls that identify languages at once."""

    def of(self, transcribes: bool, identifies: bool) -> tuple[int, int]:
        """The threads per call and the calls at once of a model that cannot change its
        threads per call (CTranslate2 keeps one team of threads per call that may run at once).

        :param transcribes: Whether the model transcribes.
        :param identifies: Whether the model identifies languages.
        :returns: Threads per call and calls at once.
        """
        if transcribes:
            return self.slot, self.slots + (self.lanes if identifies else 0)
        return self.analysis, self.lanes


def _build(entry: dict, model_dir: Path, threads: Threads, batch: int, transcribes: bool = True, identifies: bool = True) -> SpeechModel:
    """Builds the model of an entry, without loading its weights, with what the entry declares
    a request may ask of it.

    :param entry: The entry.
    :param model_dir: Where weights are kept.
    :param threads: The threads of the slots and of the analysis lanes.
    :param batch: Pieces a model that groups them itself decodes together.
    :param transcribes: Whether the model transcribes in this engine.
    :param identifies: Whether the model identifies languages in this engine.
    :returns: The model.
    """
    model = _adapter(entry, model_dir, threads, batch, transcribes, identifies)
    model.transcript_modes = tuple(entry.get("transcript_modes", ["verbatim"]))
    model.clip_seconds = float(entry.get("clip_seconds", DEFAULT_CLIP_SECONDS))
    return model


def _adapter(entry: dict, model_dir: Path, threads: Threads, batch: int, transcribes: bool = True, identifies: bool = True) -> SpeechModel:
    """Builds the model of an entry with its adapter, without loading its weights.

    :param entry: The entry.
    :param model_dir: Where weights are kept.
    :param threads: The threads of the slots and of the analysis lanes.
    :param batch: Pieces a model that groups them itself decodes together.
    :param transcribes: Whether the model transcribes in this engine.
    :param identifies: Whether the model identifies languages in this engine.
    :returns: The model.
    """
    name, languages = entry["name"], tuple(code.lower() for code in entry["languages"])
    adapter = entry["adapter"]
    if adapter == "fake":
        return FakeModel(name, languages)
    if adapter == "cohere":
        from .models.cohere import CohereModel

        return CohereModel(name, entry["repository"], entry["revision"], languages, model_dir, threads.slot if transcribes else threads.analysis, threads.analysis)
    if adapter == "whisper":
        from .models.whisper import WhisperModel

        per_call, at_once = threads.of(transcribes, identifies)
        return WhisperModel(name, entry["repository"], entry["revision"], languages, model_dir, per_call, at_once,
                            entry.get("compute_type", "int8"), int(entry.get("beam_size", 1)), batch)
    if adapter == "prompted":
        from .models.prompted import PromptedModel

        return PromptedModel(name, entry["repository"], entry["revision"], languages, model_dir, threads.slot, entry.get("names"))
    from .models.onnx_asr import OnnxAsrModel

    return OnnxAsrModel(name, entry["repository"], entry["revision"], languages, model_dir, threads.slot, entry["model"],
                        entry.get("quantization"), bool(entry.get("takes_language", False)))


@dataclass
class Catalogue:
    """The models of the engine and the model of each language."""

    default: SpeechModel
    identifier: SpeechModel
    models: dict[str, SpeechModel]
    routing: dict[str, str]

    @staticmethod
    def build(selection: Selection, model_dir: Path, threads: int, slots: int = 1, batch: int = 8, analysis_threads: int = 0, lanes: int = 1) -> "Catalogue":
        """Builds the models of a selection, each with the threads of what it does here: a
        model that transcribes with the threads of a slot, one per slot; one that only
        identifies languages with the threads of an analysis lane, one per lane.

        :param selection: The models picked.
        :param model_dir: Where weights are kept.
        :param threads: Threads of a call that transcribes.
        :param slots: Calls that transcribe at once.
        :param batch: Pieces a model that groups them itself decodes together.
        :param analysis_threads: Threads of a call that identifies languages; 0 for the threads of a slot.
        :param lanes: Calls that identify languages at once.
        :returns: The catalogue.
        """
        plan = Threads(threads, slots, analysis_threads or threads, lanes)
        transcribers = selection.transcribers
        models = {name: _build(entry, model_dir, plan, batch, name in transcribers, name == selection.identifier) for name, entry in selection.entries.items()}
        return Catalogue(models[selection.default], models[selection.identifier], models, dict(selection.routing))

    @staticmethod
    def load(file: str, model_dir: Path, threads: int, use_fake: bool = False) -> "Catalogue":
        """Reads a catalogue as it is, with its own default, identifier and routing.

        :param file: The JSON file, or empty for the built-in library.
        :param model_dir: Where weights are kept.
        :param threads: Threads per call, of every use.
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

    def options(self, languages: list[str] | tuple[str, ...]) -> dict:
        """What a request may ask of the models that will transcribe it: those of its languages
        that have one, or every model that transcribes here when it names none of them.

        :param languages: The languages of the request.
        :returns: `{"transcript_mode": [...], "region_max_seconds": {"min": ..., "max": ...}}`: the
            styles every one of those models writes, and the bounds of the pieces they all take.
        """
        models = {model.name: model for model in (self.model_for(language.lower()) for language in languages) if model is not None}
        if not models:
            models = {name: self.models[name] for name, share in self.shares().items() if share}
        return {
            "transcript_mode": [mode for mode in TRANSCRIPT_MODES if all(mode in model.transcript_modes for model in models.values())],
            "region_max_seconds": {"min": REGION_MIN_SECONDS, "max": min(model.clip_seconds for model in models.values())},
        }

    def check(self, languages: list[str] | tuple[str, ...], transcript_mode: str = "verbatim", region_max_seconds: float | None = None) -> None:
        """Refuses the options a model that will transcribe the request cannot do.

        :param languages: The languages of the request (see :meth:`options`).
        :param transcript_mode: The style asked for.
        :param region_max_seconds: The longest piece asked for, or None for the setting of the engine.
        :raises EngineError: 422 `option_unsupported`, with what may be sent instead.
        """
        allowed = self.options(languages)
        bounds = allowed["region_max_seconds"]
        if transcript_mode not in allowed["transcript_mode"]:
            raise EngineError(422, "option_unsupported", f"The model cannot write a {transcript_mode} transcript; it writes {', '.join(allowed['transcript_mode'])}", allowed=allowed)
        if region_max_seconds is not None and not bounds["min"] <= region_max_seconds <= bounds["max"]:
            raise EngineError(422, "option_unsupported", f"region_max_seconds must be between {bounds['min']:g} and {bounds['max']:g} for the model", allowed=allowed)

    def identifiable(self) -> tuple[str, ...]:
        """The languages the engine can tell apart on its own: the ones it transcribes that
        the identifying model knows.

        :returns: The languages, sorted.
        """
        return tuple(sorted(self.supported() & set(self.identifier.languages)))

    def candidates(self, wanted: tuple[str, ...]) -> tuple[str, ...]:
        """The languages the engine chooses among when a request states none: those of
        `LANGUAGE_CANDIDATES`, or every one it can tell apart when none is set.

        :param wanted: The languages set, or none.
        :returns: The languages to choose among.
        :raises ValueError: When the engine cannot tell or transcribe one of those set.
        """
        possible = self.identifiable()
        unknown = [language for language in wanted if language not in possible]
        if unknown:
            raise ValueError(f"LANGUAGE_CANDIDATES names {', '.join(unknown)}, which this engine cannot identify and transcribe; it can {', '.join(possible)}")
        return wanted or possible
