"""What the engine does: prepare a medium and transcribe its regions."""

import threading
import time
from dataclasses import dataclass, field

import numpy as np

from .admission import Slots
from .cache import CachedMedia, MediaCache
from .capacity import Plan
from .catalogue import Catalogue
from .config import EngineConfig
from .errors import EngineError, client_gone
from .loops import find_loops, split_point, without
from .media import SAMPLE_RATE, AddressGuard, extract_pcm, origin_of
from .protocols import Cancelled, SpeechDetector, SpeechModel, TranscriptMode, Word, never_cancelled
from .regions import Region, smooth, summary


@dataclass
class Counters:
    """What the engine has done since it started, for `/metrics`. Work abandoned because its
    caller went away is counted apart, never as a failure. Every repetition loop found is
    either recovered, by decoding its piece again, or cut, and left for review."""

    prepared: int = 0
    windows: int = 0
    refused_full: int = 0
    failed: int = 0
    abandoned: int = 0
    loops_found: int = 0
    loops_recovered: int = 0
    loops_cut: int = 0
    audio_seconds: float = 0.0
    speech_seconds: float = 0.0
    compute_seconds: float = 0.0
    lock: threading.Lock = field(default_factory=threading.Lock)

    def add(self, **values: float) -> None:
        """Adds to the counters.

        :param values: Counter names and amounts.
        """
        with self.lock:
            for name, amount in values.items():
                setattr(self, name, getattr(self, name) + amount)


class SpeechEngine:
    """See the module."""

    def __init__(self, config: EngineConfig, plan: Plan, catalogue: Catalogue, detector: SpeechDetector, guard: AddressGuard | None = None) -> None:
        """
        :param config: The configuration.
        :param plan: How the machine is used.
        :param catalogue: The models.
        :param detector: Finds the speech.
        :param guard: Checks addresses; built from the configuration when omitted.
        :raises ValueError: When `LANGUAGE_CANDIDATES` names a language the models cannot tell or transcribe.
        """
        self.config = config
        self.plan = plan
        self.catalogue = catalogue
        self.candidates = catalogue.candidates(config.language_candidates)
        self.detector = detector
        self.guard = guard or AddressGuard(config.allowed_hosts, config.allow_private_networks)
        self.cache = MediaCache(config.cache_dir, config.cache_ttl_seconds)
        self.slots = Slots(plan.slots)
        self.preparing = Slots(plan.prepare_slots)
        self.downloads = Slots(plan.downloads)
        self.counters = Counters()

    def prepare(self, url: str, languages: list[str], cancelled: Cancelled = never_cancelled, transcript_mode: TranscriptMode = "verbatim",
                region_max_seconds: float | None = None) -> dict:
        """Reads the audio of a medium, finds its speech and the language of each region.

        The options of the request are checked first, against the models of the languages
        expected, so that a request a model cannot do is refused before its medium is read.

        The work stops as soon as the caller goes away: while reading the medium, while
        waiting for its analysis and before each step of it; whatever was written is deleted.

        :param url: Where the medium is; HTTPS, readable for a while.
        :param languages: Languages expected: one fixes it, several narrow the choice, none leaves it to `LANGUAGE_CANDIDATES`.
        :param cancelled: Tells whether the caller went away.
        :param transcript_mode: The style its windows will be transcribed in, checked here.
        :param region_max_seconds: The longest region to cut, or None for `REGION_MAX_SECONDS`.
        :returns: The medium identifier, its length, its regions and its languages.
        :raises EngineError: 422 `option_unsupported` when a model cannot do the options; when the
            medium cannot be read or the engine is full, or 499 `client_gone` when the caller went away.
        """
        expected = tuple(dict.fromkeys(language.lower() for language in languages))
        self.catalogue.check(expected, transcript_mode, region_max_seconds)
        longest = region_max_seconds if region_max_seconds is not None else self.config.region_max_seconds
        begun = time.monotonic()
        try:
            with self.downloads.take():
                started = time.monotonic()
                final = self.guard.resolve(url, timeout=30)
                media_id, path = self.cache.new_path()
                duration = extract_pcm(final, path, self.config.max_media_seconds, self.config.media_timeout_seconds, origin_of(url), cancelled,
                                       self.config.media_timeout_per_second, self.config.media_timeout_margin_seconds)
            downloaded = time.monotonic()
            try:
                self._stop_if(cancelled)
                with self.preparing.wait(self.config.media_timeout_seconds, cancelled):
                    admitted = time.monotonic()
                    self._stop_if(cancelled)
                    media = CachedMedia(media_id, path, duration)
                    regions = [Region(start, end) for start, end in self.detector.regions(media.pcm_map(), longest)]
                    found = time.monotonic()
                    self._identify(media, regions, expected, cancelled)
                    media.regions = regions
                    identified = time.monotonic()
            except BaseException:
                path.unlink(missing_ok=True)
                raise
            self.cache.add(media)
            speech = sum(region.seconds for region in regions)
            self.counters.add(prepared=1, audio_seconds=duration, compute_seconds=time.monotonic() - started)
            print(f"[engine] prepared {duration:.0f} s of audio, {len(regions)} regions: download {downloaded - started:.1f} s, "
                  f"waited {admitted - downloaded:.1f} s for analysis, speech {found - admitted:.1f} s, languages {identified - found:.1f} s", flush=True)
        except EngineError as error:
            if error.code == "client_gone":
                self._abandoned("a medium being prepared", begun)
            else:
                self.counters.add(refused_full=1 if error.code == "engine_full" else 0, failed=0 if error.code == "engine_full" else 1)
            raise
        return {
            "media_id": media_id,
            "duration_ms": round(duration * 1000),
            "speech_ms": round(speech * 1000),
            "regions": [region.to_json() for region in regions],
            "languages": summary(regions, self.catalogue.supported()),
        }

    def transcribe(self, media_id: str, regions: list[dict], cancelled: Cancelled = never_cancelled, transcript_mode: TranscriptMode = "verbatim") -> dict:
        """Transcribes regions of a prepared medium, each with the model of its language:
        in batches of regions of similar length, or all at once in the order of the medium
        for a model that groups them itself. The work stops between batches once the
        caller went away.

        :param media_id: The medium.
        :param regions: Regions with `start_ms`, `end_ms` and `language`.
        :param cancelled: Tells whether the caller went away.
        :param transcript_mode: The style of the transcript, which every model of the regions must write.
        :returns: The timed words, with times in milliseconds from the start of the medium,
            the model that transcribed each language and, in `review`, the stretches whose
            words were left out because the model looped on them (see :meth:`_without_loops`).
        :raises EngineError: When the medium is unknown, a language has no model, a model cannot
            write the style (422 `option_unsupported`) or the engine is full, or 499 `client_gone`
            when the caller went away.
        """
        begun = time.monotonic()
        media = self.cache.get(media_id)
        if media is None:
            raise EngineError(404, "media_not_found", "The medium is not prepared, or was released")
        groups: dict[str, list[dict]] = {}
        for region in regions:
            language = str(region.get("language") or "").lower()
            if self.catalogue.model_for(language) is None:
                raise EngineError(422, "language_unsupported", f"No model transcribes {language or 'an unknown language'}")
            groups.setdefault(language, []).append(region)
        self.catalogue.check(tuple(groups), transcript_mode)
        try:
            with self.slots.take():
                started = time.monotonic()
                words: list[dict] = []
                review: list[dict] = []
                for language, group in groups.items():
                    model = self.catalogue.model_for(language)
                    ordered = sorted(group, key=lambda one: (one["start_ms"], one["end_ms"]) if model.packs else (one["end_ms"] - one["start_ms"], 0))
                    size = len(ordered) if model.packs else self.plan.batch_size
                    for index in range(0, len(ordered), size):
                        self._stop_if(cancelled)
                        batch = ordered[index:index + size]
                        pieces = [media.samples(MediaCache.seconds_to_samples(one["start_ms"]), MediaCache.seconds_to_samples(one["end_ms"])) for one in batch]
                        for region, piece, found in zip(batch, pieces, model.transcribe(pieces, language, transcript_mode)):
                            found, cut = self._without_loops(model, language, piece, found, region["start_ms"], cancelled, transcript_mode)
                            for start, end, text in found:
                                words.append({"start_ms": region["start_ms"] + round(start * 1000), "end_ms": region["start_ms"] + round(end * 1000), "text": text, "language": language})
                            for start, end in cut:
                                review.append({"start_ms": region["start_ms"] + round(start * 1000), "end_ms": region["start_ms"] + round(end * 1000), "reason": "repetition"})
                speech = sum(one["end_ms"] - one["start_ms"] for one in regions) / 1000
                self.counters.add(windows=1, speech_seconds=speech, compute_seconds=time.monotonic() - started)
        except EngineError as error:
            if error.code == "engine_full":
                self.counters.add(refused_full=1)
            elif error.code == "client_gone":
                self._abandoned("regions being transcribed", begun)
            raise
        words.sort(key=lambda one: (one["start_ms"], one["end_ms"]))
        review.sort(key=lambda one: (one["start_ms"], one["end_ms"]))
        return {"words": words, "models": {language: self.catalogue.model_for(language).name for language in groups}, "review": review}

    def release(self, media_id: str) -> bool:
        """Deletes the audio of a medium.

        :param media_id: The medium.
        :returns: Whether it was there.
        """
        return self.cache.remove(media_id)

    @staticmethod
    def _stop_if(cancelled: Cancelled) -> None:
        """Stops the work when its caller went away.

        :param cancelled: Tells whether the caller went away.
        :raises EngineError: 499 `client_gone` when it has.
        """
        if cancelled():
            raise client_gone()

    def _without_loops(self, model: SpeechModel, language: str, piece: np.ndarray, words: list[Word], offset_ms: int,
                       cancelled: Cancelled = never_cancelled, mode: TranscriptMode = "verbatim") -> tuple[list[Word], list[tuple[float, float]]]:
        """The words of a piece without repetition loops.

        A loop comes from where the decoder stands, and decoding the same piece again gives
        the same loop. The piece is therefore split where the loop starts (or in the middle,
        when the loop starts at one of its ends) and each part is decoded on its own call, so
        the decoder starts the stretch afresh, without the text it wrote before. When neither
        part loops, their words replace those of the piece. Otherwise the words of the loops
        are left out, those before and after them are kept, and the stretches are returned
        for review.

        :param model: The model that decoded the piece.
        :param language: Its language.
        :param piece: Its audio.
        :param words: The words the model wrote for it, timed from its start.
        :param offset_ms: Where the piece starts in the medium, for the log.
        :param cancelled: Tells whether the caller went away; looked at before decoding again.
        :param mode: The style of the transcript; the parts are decoded in the same one.
        :returns: The words to keep and the (start, end) seconds of every stretch left out.
        :raises EngineError: 499 `client_gone` when the caller went away.
        """
        loops = find_loops(words, self.config.loop_repeats)
        if not loops:
            return words, []
        self.counters.add(loops_found=len(loops))
        self._stop_if(cancelled)
        seconds = len(piece) / SAMPLE_RATE
        at = split_point(words, loops, seconds)
        cut = int(at * SAMPLE_RATE)
        head, tail = piece[:cut], piece[cut:]
        again = list(model.transcribe([head], language, mode)[0]) if len(head) else []
        if len(tail):
            again += [(start + at, end + at, text) for start, end, text in model.transcribe([tail], language, mode)[0]]
        where = f"{offset_ms / 1000 + words[loops[0][0]][0]:.1f} s"
        if not find_loops(again, self.config.loop_repeats):
            self.counters.add(loops_recovered=len(loops))
            print(f"[engine] repetition loop at {where}: decoded again in two parts", flush=True)
            return again, []
        self.counters.add(loops_cut=len(loops))
        print(f"[engine] repetition loop at {where}: it loops again, {sum(last - first for first, last in loops)} words left out for review", flush=True)
        return without(words, loops), [(words[first][0], words[last - 1][1]) for first, last in loops]

    def _abandoned(self, what: str, begun: float) -> None:
        """Counts and tells work abandoned because its caller went away; it is no failure.

        :param what: The work, in words.
        :param begun: When it started, from :func:`time.monotonic`.
        """
        self.counters.add(abandoned=1)
        print(f"[engine] abandoned {what} after {time.monotonic() - begun:.1f} s: the caller went away", flush=True)

    def _identify(self, media: CachedMedia, regions: list[Region], expected: tuple[str, ...], cancelled: Cancelled = never_cancelled) -> None:
        """Gives every region its language: the candidate when there is only one, otherwise
        the one the identifying model finds among the candidates, smoothed. The candidates
        are the languages expected, or those of the engine when the request states none. The
        model hears the first seconds of each region, which tell the language as well as
        the whole of it at a fraction of the work.

        :param media: The medium.
        :param regions: Its regions.
        :param expected: Languages expected.
        :param cancelled: Tells whether the caller went away; looked at before each batch.
        :raises EngineError: 499 `client_gone` when the caller went away.
        """
        if not regions:
            return
        candidates = expected or self.candidates
        if len(candidates) == 1:
            for region in regions:
                region.language, region.confidence = candidates[0], 1.0
            return
        model = self.catalogue.identifier
        sample = int(self.config.language_sample_seconds * SAMPLE_RATE)
        for index in range(0, len(regions), self.plan.batch_size):
            self._stop_if(cancelled)
            batch = regions[index:index + self.plan.batch_size]
            votes = model.identify([media.samples(region.start, min(region.end, region.start + sample)) for region in batch], candidates)
            for region, (language, confidence) in zip(batch, votes):
                region.language, region.confidence = language, confidence
        smooth(regions, self.config.language_min_span_seconds)
