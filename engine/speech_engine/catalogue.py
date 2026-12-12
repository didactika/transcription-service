"""The catalogue of models: which models there are and which one transcribes each language.

It is a JSON file (`MODELS_FILE`), so that adding a language is editing a line:

    {
      "default": "cohere-transcribe-2.0-nano",
      "models": [{"name": "cohere-transcribe-2.0-nano", "adapter": "cohere",
                  "repository": "CohereLabs/cohere-transcribe-2.0-nano",
                  "revision": "5c711e69110b7a9759876fe2e1ad4d831ab7bdc8",
                  "languages": ["ar", "de", "el", "en", "es", "fr", "it", "ja", "ko", "nl", "pl", "pt", "vi", "zh"]}],
      "routing": {}
    }

Every language of a model goes to it, unless `routing` sends it to another; the default
model identifies the languages of a medium.
"""

import json
from dataclasses import dataclass
from pathlib import Path

from .models.base import SpeechModel
from .models.fake import FakeModel

DEFAULT_CATALOGUE = {
    "default": "cohere-transcribe-2.0-nano",
    "models": [{
        "name": "cohere-transcribe-2.0-nano",
        "adapter": "cohere",
        "repository": "CohereLabs/cohere-transcribe-2.0-nano",
        "revision": "5c711e69110b7a9759876fe2e1ad4d831ab7bdc8",
        "languages": ["ar", "de", "el", "en", "es", "fr", "it", "ja", "ko", "nl", "pl", "pt", "vi", "zh"],
    }],
    "routing": {},
}

FAKE_CATALOGUE = {"default": "fake", "models": [{"name": "fake", "adapter": "fake", "languages": ["en", "es", "fr", "pt", "it"]}], "routing": {}}


@dataclass
class Catalogue:
    """The models of the engine and the model of each language."""

    default: SpeechModel
    models: dict[str, SpeechModel]
    routing: dict[str, str]

    @staticmethod
    def load(file: str, model_dir: Path, threads: int, use_fake: bool = False) -> "Catalogue":
        """Reads the catalogue.

        :param file: The JSON file, or empty for the built-in catalogue.
        :param model_dir: Where weights are kept.
        :param threads: Threads per call.
        :param use_fake: Uses the model without weights; for tests.
        :returns: The catalogue.
        :raises ValueError: When an entry is not usable.
        """
        data = FAKE_CATALOGUE if use_fake else (json.loads(Path(file).read_text(encoding="utf-8")) if file else DEFAULT_CATALOGUE)
        models: dict[str, SpeechModel] = {}
        for entry in data["models"]:
            languages = tuple(code.lower() for code in entry["languages"])
            if entry["adapter"] == "fake":
                models[entry["name"]] = FakeModel(entry["name"], languages)
            elif entry["adapter"] == "cohere":
                from .models.cohere import CohereModel

                models[entry["name"]] = CohereModel(entry["name"], entry["repository"], entry["revision"], languages, model_dir, threads)
            else:
                raise ValueError(f"Unknown adapter {entry['adapter']}")
        if data["default"] not in models:
            raise ValueError("The default model is not in the catalogue")
        routing = {language.lower(): name for language, name in data.get("routing", {}).items()}
        for language, name in routing.items():
            if name not in models:
                raise ValueError(f"routing sends {language} to an unknown model")
        return Catalogue(models[data["default"]], models, routing)

    def supported(self) -> set[str]:
        """Every language some model transcribes.

        :returns: The languages.
        """
        return {language for model in self.models.values() for language in model.languages} | set(self.routing)

    def model_for(self, language: str) -> SpeechModel | None:
        """The model that transcribes a language.

        :param language: The language.
        :returns: The model, or None when no model covers it.
        """
        if language in self.routing:
            return self.models[self.routing[language]]
        if language in self.default.languages:
            return self.default
        return next((model for model in self.models.values() if language in model.languages), None)
