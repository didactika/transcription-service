"""The models the engine knows without being given a catalogue file.

Each entry names an adapter (the code that runs the model), where its weights come from
at an exact revision, the languages it transcribes and how much memory it takes: `memory_mb`
for the weights, loaded once, `slot_memory_mb` for each transcription that runs at the same
time, at its peak with the planned batch of 8, and `analysis_memory_mb` for an analysis lane
when the model identifies languages (the memory of a transcription when it is not given). The
engine plans its slots from those figures. The figures of Cohere Transcribe were measured in the
engine (see the study of its efficiency): 2031 MiB for the weights and the runtime, at most
1194 MiB per transcription with three at once, and 705 MiB for an analysis lane that identifies
the languages of an hour of audio; Whisper tiny, 234 MiB for the same lane, in 24.5 s instead of
214.8 s.

`ENGINE_MODEL` picks one of these by name. A catalogue file (`MODELS_FILE`) has the same
shape and replaces this list, for a model that is not here.

Each entry also declares what a request may ask of the model. The engine checks a request
against it and refuses what the model cannot do; it never ignores an option.

- `transcript_modes`: the transcript styles it writes. `verbatim` keeps fillers, false starts
  and repetitions; `clean` leaves them out. Only Cohere Transcribe 2.0 writes both: its
  processor puts the style in the prompt of the decoder (`<|verbatim|>` or `<|clean|>`).
  Whisper, Parakeet, Canary and Rumble have no such switch and write `verbatim` only.
- `clip_seconds`: the longest piece of speech the model hears in one clip, which bounds the
  `region_max_seconds` of a request. Cohere Transcribe 2.0 takes 35 s (`max_audio_clip_s` of
  the feature extractor in its `processor_config.json`; past it the processor cuts the audio
  into chunks); Whisper hears clips of 30 s. Parakeet, Canary and Rumble are given 30 s, the
  longest piece the engine has been measured with for them, not a limit of their own.

An entry that leaves them out writes `verbatim` only and takes pieces of up to 30 s.
"""

COHERE_LANGUAGES = ["ar", "de", "el", "en", "es", "fr", "it", "ja", "ko", "nl", "pl", "pt", "vi", "zh"]

WHISPER_LANGUAGES = [
    "af", "am", "ar", "as", "az", "ba", "be", "bg", "bn", "bo", "br", "bs", "ca", "cs", "cy", "da", "de", "el", "en", "es", "et", "eu", "fa",
    "fi", "fo", "fr", "gl", "gu", "ha", "haw", "he", "hi", "hr", "ht", "hu", "hy", "id", "is", "it", "ja", "jw", "ka", "kk", "km", "kn", "ko",
    "la", "lb", "ln", "lo", "lt", "lv", "mg", "mi", "mk", "ml", "mn", "mr", "ms", "mt", "my", "ne", "nl", "nn", "no", "oc", "pa", "pl", "ps",
    "pt", "ro", "ru", "sa", "sd", "si", "sk", "sl", "sn", "so", "sq", "sr", "su", "sv", "sw", "ta", "te", "tg", "th", "tk", "tl", "tr", "tt",
    "uk", "ur", "uz", "vi", "yi", "yo", "zh",
]

EUROPEAN_LANGUAGES = [
    "bg", "cs", "da", "de", "el", "en", "es", "et", "fi", "fr", "hr", "hu", "it", "lt", "lv", "mt", "nl", "pl", "pt", "ro", "ru", "sk", "sl",
    "sv", "uk",
]

RUMBLE_LANGUAGES = [
    "af", "ar", "bn", "bs", "ca", "ceb", "cs", "da", "de", "el", "en", "es", "eu", "fa", "fi", "fil", "fr", "hi", "hr", "hu", "id", "is", "it",
    "ja", "ko", "lt", "lv", "mk", "ms", "mt", "nb", "nl", "pl", "pt", "ro", "ru", "sq", "sr", "sv", "th", "tr", "uk", "vi", "yue", "zh",
]

DEFAULT_MODEL = "cohere-transcribe-2.0-nano"
DEFAULT_IDENTIFIER = "whisper-tiny"


def _whisper(size: str, repository: str, revision: str, memory_mb: int, slot_memory_mb: int, analysis_memory_mb: int = 0) -> dict:
    entry = {
        "name": f"whisper-{size}", "adapter": "whisper", "repository": repository, "revision": revision, "languages": WHISPER_LANGUAGES,
        "compute_type": "int8", "beam_size": 1, "memory_mb": memory_mb, "slot_memory_mb": slot_memory_mb,
        "transcript_modes": ["verbatim"], "clip_seconds": 30,
    }
    return {**entry, "analysis_memory_mb": analysis_memory_mb} if analysis_memory_mb else entry


LIBRARY = {
    "default": DEFAULT_MODEL,
    "models": [
        {
            "name": "cohere-transcribe-2.0-nano", "adapter": "cohere", "repository": "CohereLabs/cohere-transcribe-2.0-nano",
            "revision": "5c711e69110b7a9759876fe2e1ad4d831ab7bdc8", "languages": COHERE_LANGUAGES, "memory_mb": 2048, "slot_memory_mb": 1280,
            "analysis_memory_mb": 768, "transcript_modes": ["verbatim", "clean"], "clip_seconds": 35,
        },
        _whisper("tiny", "Systran/faster-whisper-tiny", "d90ca5fe260221311c53c58e660288d3deb8d356", 192, 256, 256),
        _whisper("base", "Systran/faster-whisper-base", "ebe41f70d5b6dfa9166e2c581c45c9c0cfc57b66", 384, 384),
        _whisper("small", "Systran/faster-whisper-small", "536b0662742c02347bc0e980a01041f333bce120", 896, 512),
        _whisper("medium", "Systran/faster-whisper-medium", "08e178d48790749d25932bbc082711ddcfdfbc4f", 1792, 768),
        _whisper("large-v3", "Systran/faster-whisper-large-v3", "edaa852ec7e145841d8ffdb056a99866b5f0a478", 4352, 1280),
        _whisper("large-v3-turbo", "mobiuslabsgmbh/faster-whisper-large-v3-turbo", "0a363e9161cbc7ed1431c9597a8ceaf0c4f78fcf", 1792, 768),
        {
            "name": "parakeet-tdt-0.6b-v3", "adapter": "onnx-asr", "model": "nemo-parakeet-tdt-0.6b-v3",
            "repository": "istupakov/parakeet-tdt-0.6b-v3-onnx", "revision": "8f23f0c03c8761650bdb5b40aaf3e40d2c15f1ce",
            "languages": EUROPEAN_LANGUAGES, "memory_mb": 2816, "slot_memory_mb": 640, "transcript_modes": ["verbatim"], "clip_seconds": 30,
        },
        {
            "name": "parakeet-tdt-0.6b-v3-int8", "adapter": "onnx-asr", "model": "nemo-parakeet-tdt-0.6b-v3", "quantization": "int8",
            "repository": "istupakov/parakeet-tdt-0.6b-v3-onnx", "revision": "8f23f0c03c8761650bdb5b40aaf3e40d2c15f1ce",
            "languages": EUROPEAN_LANGUAGES, "memory_mb": 2048, "slot_memory_mb": 640, "transcript_modes": ["verbatim"], "clip_seconds": 30,
        },
        {
            "name": "canary-1b-v2-int8", "adapter": "onnx-asr", "model": "nemo-canary-1b-v2", "quantization": "int8", "takes_language": True,
            "repository": "istupakov/canary-1b-v2-onnx", "revision": "5ebc1520cef7b6b318b3526ad17adbfe00bc1bfc",
            "languages": EUROPEAN_LANGUAGES, "memory_mb": 2304, "slot_memory_mb": 768, "transcript_modes": ["verbatim"], "clip_seconds": 30,
        },
        {
            "name": "rumble-2-flash", "adapter": "prompted", "repository": "Reson8/Rumble-2-Flash",
            "revision": "95bd5f9133a2398e5e48a98c089fe48e122bde97", "languages": RUMBLE_LANGUAGES, "memory_mb": 2560, "slot_memory_mb": 1024, "transcript_modes": ["verbatim"], "clip_seconds": 30,
        },
    ],
    "routing": {},
}

FAKE_LIBRARY = {
    "default": "fake",
    "models": [{"name": "fake", "adapter": "fake", "languages": ["en", "es", "fr", "pt", "it"], "memory_mb": 0, "slot_memory_mb": 0,
                "transcript_modes": ["verbatim", "clean"], "clip_seconds": 35}],
    "routing": {},
}
