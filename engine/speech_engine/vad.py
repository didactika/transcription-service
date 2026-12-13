"""
Voice activity detection with Silero VAD (ONNX): which parts of an audio hold speech.

The model (assets/silero_vad_v6.onnx) and this code come from faster-whisper
(https://github.com/SYSTRAN/faster-whisper, MIT), which adapted them from Silero VAD
(https://github.com/snakers4/silero-vad, MIT); see NOTICE. The whole audio is scored in a
few batched calls, so an hour of audio takes a couple of seconds on one thread.

The model works on windows of WINDOW_SAMPLES samples of 16 kHz audio and returns, for each
one, the probability that it holds speech. Speech starts at a window above `threshold`
and ends after `min_silence_duration_ms` of windows below `neg_threshold`.
"""
import functools
import os
from dataclasses import dataclass
from typing import Optional

import numpy as np

SAMPLE_RATE = 16000
WINDOW_SAMPLES = 512
CONTEXT_SAMPLES = 64
MODEL_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "assets", "silero_vad_v6.onnx")


@dataclass
class VadOptions:
    """
    threshold: windows with a speech probability above it are speech.
    neg_threshold: windows below it are silence; between both values a window keeps the
      state of the previous one. Default: threshold - 0.15.
    min_speech_duration_ms: shorter stretches of speech are dropped.
    max_speech_duration_s: longer stretches are split, at the last silence of more than
      98 ms if there is one, otherwise right there.
    min_silence_duration_ms: silence needed to end a stretch of speech.
    speech_pad_ms: every stretch is widened by this much on each side.
    """

    threshold: float = 0.5
    neg_threshold: Optional[float] = None
    min_speech_duration_ms: int = 0
    max_speech_duration_s: float = float("inf")
    min_silence_duration_ms: int = 2000
    speech_pad_ms: int = 400


class SileroVadModel:
    def __init__(self, path: str):
        import onnxruntime
        options = onnxruntime.SessionOptions()
        options.inter_op_num_threads = 1
        options.intra_op_num_threads = 1
        options.enable_cpu_mem_arena = False
        options.log_severity_level = 4
        self.session = onnxruntime.InferenceSession(path, providers=["CPUExecutionProvider"], sess_options=options)

    def __call__(self, audio: np.ndarray) -> np.ndarray:
        """Speech probability of every window of `audio`, whose length must be a multiple
        of WINDOW_SAMPLES."""
        state_h = np.zeros((1, 1, 128), dtype="float32")
        state_c = np.zeros((1, 1, 128), dtype="float32")
        windows = audio.reshape(-1, WINDOW_SAMPLES)
        context = windows[..., -CONTEXT_SAMPLES:]
        context[-1] = 0
        context = np.roll(context, 1, 0)
        windows = np.concatenate([context, windows], 1)

        outputs = []
        for index in range(0, windows.shape[0], 10000):
            output, state_h, state_c = self.session.run(
                None, {"input": windows[index:index + 10000], "h": state_h, "c": state_c})
            outputs.append(output)
        return np.concatenate(outputs, axis=0)


@functools.lru_cache
def get_model() -> SileroVadModel:
    return SileroVadModel(MODEL_PATH)


def get_speech_timestamps(audio: np.ndarray, options: Optional[VadOptions] = None) -> list:
    """Stretches of speech of 16 kHz mono float32 audio, as [{"start", "end"}] in samples."""
    options = options or VadOptions()
    threshold = options.threshold
    neg_threshold = options.neg_threshold
    if neg_threshold is None:
        neg_threshold = max(threshold - 0.15, 0.01)
    min_speech_samples = SAMPLE_RATE * options.min_speech_duration_ms / 1000
    speech_pad_samples = SAMPLE_RATE * options.speech_pad_ms / 1000
    max_speech_samples = SAMPLE_RATE * options.max_speech_duration_s - WINDOW_SAMPLES - 2 * speech_pad_samples
    min_silence_samples = SAMPLE_RATE * options.min_silence_duration_ms / 1000
    min_silence_samples_at_max_speech = SAMPLE_RATE * 98 / 1000
    audio_length_samples = len(audio)

    padded_audio = np.pad(audio, (0, WINDOW_SAMPLES - audio.shape[0] % WINDOW_SAMPLES))
    speech_probs = get_model()(padded_audio)

    triggered = False
    speeches = []
    current_speech = {}
    temp_end = 0
    prev_end = next_start = 0

    for i, speech_prob in enumerate(speech_probs):
        if (speech_prob >= threshold) and temp_end:
            temp_end = 0
            if next_start < prev_end:
                next_start = WINDOW_SAMPLES * i

        if (speech_prob >= threshold) and not triggered:
            triggered = True
            current_speech["start"] = WINDOW_SAMPLES * i
            continue

        if triggered and (WINDOW_SAMPLES * i) - current_speech["start"] > max_speech_samples:
            if prev_end:
                current_speech["end"] = prev_end
                speeches.append(current_speech)
                current_speech = {}
                if next_start < prev_end:
                    triggered = False
                else:
                    current_speech["start"] = next_start
                prev_end = next_start = temp_end = 0
            else:
                current_speech["end"] = WINDOW_SAMPLES * i
                speeches.append(current_speech)
                current_speech = {}
                prev_end = next_start = temp_end = 0
                triggered = False
                continue

        if (speech_prob < neg_threshold) and triggered:
            if not temp_end:
                temp_end = WINDOW_SAMPLES * i
            if (WINDOW_SAMPLES * i) - temp_end > min_silence_samples_at_max_speech:
                prev_end = temp_end
            if (WINDOW_SAMPLES * i) - temp_end < min_silence_samples:
                continue
            current_speech["end"] = temp_end
            if (current_speech["end"] - current_speech["start"]) > min_speech_samples:
                speeches.append(current_speech)
            current_speech = {}
            prev_end = next_start = temp_end = 0
            triggered = False
            continue

    if current_speech and (audio_length_samples - current_speech["start"]) > min_speech_samples:
        current_speech["end"] = audio_length_samples
        speeches.append(current_speech)

    for i, speech in enumerate(speeches):
        if i == 0:
            speech["start"] = int(max(0, speech["start"] - speech_pad_samples))
        if i != len(speeches) - 1:
            silence_duration = speeches[i + 1]["start"] - speech["end"]
            if silence_duration < 2 * speech_pad_samples:
                speech["end"] += int(silence_duration // 2)
                speeches[i + 1]["start"] = int(max(0, speeches[i + 1]["start"] - silence_duration // 2))
            else:
                speech["end"] = int(min(audio_length_samples, speech["end"] + speech_pad_samples))
                speeches[i + 1]["start"] = int(max(0, speeches[i + 1]["start"] - speech_pad_samples))
        else:
            speech["end"] = int(min(audio_length_samples, speech["end"] + speech_pad_samples))

    return speeches
