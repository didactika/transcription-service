---
title: Audio cleaning
summary: The six ways of cleaning the audio before transcribing it that the study tried, the errors each one leaves with two models, the time each one adds, and why the service uses none.
order: 50
---

It seems natural that removing the noise from a recording before transcribing it should lower the errors. The study tested that idea with six ways of cleaning the audio and two speech models. None of them helped in a consistent way, and the service does not clean the audio. This page holds the figures.

The conditions are those of the [Overview of the study](page:studies/overview): a workstation with an Intel Core i9-14900KF processor and no graphics card, and each program in a container of 20 cores and 8 GB.

## What was tried

Each strategy takes the audio of a recording and returns another audio, which is then transcribed as usual.

| Strategy | Tool | What it does |
|---|---|---|
| No cleaning | ffmpeg | Only extracts the audio as one channel at 16 kHz. It is the point of comparison |
| Volume normalisation | ffmpeg `loudnorm` | Brings the whole recording to the same loudness |
| Voice band-pass and volume | ffmpeg | Keeps the frequencies between 80 and 7600 Hz, where the voice is, and raises the volume |
| Spectral noise reduction | ffmpeg `afftdn` | Estimates the constant noise and subtracts it |
| Neural noise reduction | RNNoise | A small neural network trained to remove noise from speech |
| Neural speech enhancement | MetricGAN+ | A neural network that rebuilds a cleaner voice |
| Voice and music separation | Demucs | A neural network that separates the voice from the rest of the sound |

A seventh tool, DeepFilterNet 3, was not run: it had no package for the version of Python the study used.

## How it was measured

- **Recordings.** One recording of five minutes of read speech in Spanish, with a human transcript, and three copies of it with noise, music or a murmur of other voices (*babble*) mixed in 10 dB below the speech.
- **Models.** Cohere Transcribe 2.0 nano and Whisper large-v3 turbo.
- **Figure.** The *word error rate* (WER): the share of words written wrong against the human transcript. Lower is better. The row *No cleaning* is the figure to compare each strategy with.

A clip of five minutes holds about 780 words. Half a point of WER is about four words, so small differences in these tables are a handful of words.

## Errors with Cohere Transcribe 2.0 nano

| Strategy | Clean | Noise 10 dB | Music 10 dB | Babble 10 dB |
|---|---|---|---|---|
| No cleaning | 3.0 % | 3.0 % | 2.3 % | 4.4 % |
| Volume normalisation · ffmpeg `loudnorm` | 3.0 % | 2.7 % | 3.0 % | 3.5 % |
| Voice band-pass 80–7600 Hz and volume · ffmpeg | 3.0 % | 3.0 % | 2.3 % | 3.2 % |
| Spectral noise reduction · ffmpeg `afftdn` | 2.6 % | 3.1 % | 2.3 % | 3.7 % |
| Neural noise reduction · RNNoise | 2.3 % | 3.0 % | 1.9 % | 4.1 % |
| Neural speech enhancement · MetricGAN+ | 2.7 % | 3.2 % | 2.7 % | 4.9 % |
| Voice and music separation · Demucs | 3.1 % | 3.6 % | 2.2 % | 4.6 % |

- On the clean recording, no strategy changes the result by more than 0.7 points.
- With noise, the best strategy wins 0.3 points and three of them lose.
- With other voices, the band-pass wins 1.2 points; MetricGAN+ and Demucs lose.
- Volume normalisation wins with noise and other voices and loses 0.7 points with music.
- RNNoise and the band-pass never lose with this model. With Whisper large-v3 turbo, below, RNNoise loses in three columns and the band-pass in two.

## Errors with Whisper large-v3 turbo

| Strategy | Clean | Noise 10 dB | Music 10 dB | Babble 10 dB |
|---|---|---|---|---|
| No cleaning | 2.1 % | 1.9 % | 1.8 % | 1.8 % |
| Volume normalisation · ffmpeg `loudnorm` | 2.1 % | 1.9 % | 2.3 % | 2.3 % |
| Voice band-pass 80–7600 Hz and volume · ffmpeg | 2.1 % | 2.3 % | 2.2 % | 1.8 % |
| Spectral noise reduction · ffmpeg `afftdn` | 2.1 % | 2.3 % | 1.8 % | 2.4 % |
| Neural noise reduction · RNNoise | 2.1 % | 2.6 % | 2.3 % | 3.5 % |
| Neural speech enhancement · MetricGAN+ | 2.3 % | 3.3 % | 3.1 % | 4.6 % |
| Voice and music separation · Demucs | 2.1 % | 2.1 % | 2.2 % | 8.5 % |

- No strategy improves a single column. The best they do is to leave it as it was.
- The neural strategies make it worse: MetricGAN+ goes from 1.8 % to 4.6 % with other voices.
- Demucs takes the WER with other voices from 1.8 % to 8.5 %.

## The time each strategy adds

Seconds of processing for one hour of audio, on the 20 cores.

| Strategy | Seconds of processing per hour of audio |
|---|---|
| No cleaning · audio extraction only | 4.8 |
| Volume normalisation · ffmpeg `loudnorm` | 35.8 |
| Voice band-pass 80–7600 Hz and volume · ffmpeg | 2.1 |
| Spectral noise reduction · ffmpeg `afftdn` | 8.8 |
| Neural noise reduction · RNNoise | 33.1 |
| Neural speech enhancement · MetricGAN+ | 16.5 |
| Voice and music separation · Demucs | 757.4 |

Extracting the audio, which the service has to do in any case, costs 4.8 seconds per hour. Demucs adds 757.4 seconds, 12.6 minutes, to each hour of audio: several times what the transcription itself takes with the default model, 1.9 minutes.

## What the service does

The service does not clean the audio. It only extracts it as one channel at 16 kHz.

- No strategy lowers the errors in a consistent way, for either model.
- With Whisper large-v3 turbo, the neural strategies are those that do most harm.
- Both models already cope with noise at this level: without cleaning, Cohere Transcribe keeps 3.0 % with noise and Whisper large-v3 turbo 1.9 %.
- Every strategy adds time, from 2.1 seconds per hour of audio to 757.4, and the slowest takes longer than the transcription.

## Limits

- Cleaning was tested in Spanish only, with noise 10 dB below the speech. Audio that is much more degraded could give a different result.
- One recording of five minutes per condition is a small sample: the differences of a few tenths are within what a handful of words changes.
