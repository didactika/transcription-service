"""Errors the engine answers with a stable code."""


class EngineError(Exception):
    """An error with an HTTP status and a stable code for the control plane."""

    def __init__(self, status: int, code: str, message: str, retryable: bool = False) -> None:
        """
        :param status: The HTTP status to answer.
        :param code: The stable code (`media_unreachable`, `media_unsupported`…).
        :param message: What happened, without internal data.
        :param retryable: Whether trying again may work.
        """
        super().__init__(message)
        self.status = status
        self.code = code
        self.message = message
        self.retryable = retryable


def client_gone() -> EngineError:
    """The error of work abandoned because its caller went away; nobody reads the answer.

    :returns: 499 `client_gone`.
    """
    return EngineError(499, "client_gone", "The caller went away", retryable=True)
