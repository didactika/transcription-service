"""Starts the engine: `python -m speech_engine`.

The default model is loaded before the engine reports ready; media unused for their time
to live are removed every minute; SIGTERM stops taking requests and finishes the ones in
flight.
"""

import os
import signal
import sys
import threading

from . import capacity
from .catalogue import Catalogue
from .config import EngineConfig
from .engine import SpeechEngine
from .regions import EnergyDetector, SileroDetector
from .server import serve


def main() -> None:
    """Runs the engine until it is stopped."""
    config = EngineConfig.from_environment()
    plan = capacity.plan(config.memory_share, config.slots, config.threads_per_slot, config.batch_size)
    fake = config.model == "fake"
    catalogue = Catalogue.load(config.catalogue_file, config.model_dir, plan.threads_per_slot, use_fake=fake)
    detector = EnergyDetector() if os.environ.get("ENGINE_DETECTOR") == "energy" else SileroDetector()
    engine = SpeechEngine(config, plan, catalogue, detector)
    ready = threading.Event()
    server = serve(engine, ready)
    print(f"[engine] {plan.describe()}", flush=True)

    def load() -> None:
        catalogue.default.load()
        ready.set()
        print(f"[engine] model {catalogue.default.name} loaded", flush=True)

    def sweep() -> None:
        while True:
            threading.Event().wait(60)
            engine.cache.purge()

    threading.Thread(target=load, daemon=True).start()
    threading.Thread(target=sweep, daemon=True).start()

    def stop(_signal: int, _frame: object) -> None:
        threading.Thread(target=server.shutdown, daemon=True).start()

    signal.signal(signal.SIGTERM, stop)
    signal.signal(signal.SIGINT, stop)
    print(f"[engine] listening on port {config.port}", flush=True)
    server.serve_forever()
    server.server_close()
    sys.exit(0)


if __name__ == "__main__":
    main()
