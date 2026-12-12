"""Speech engine of transcription-service: turns the speech of a media into timed words.

It is called only by the control plane of the service, over the internal network, with a
token. It prepares a media (reads its audio, maps where there is speech and in which
language), then transcribes the speech regions it is given, with the model of each
language, as fast as the machine allows and never beyond its memory budget.
"""

__version__ = "1.0.0"
