"""Starts the engine: `python -m speech_engine`.

The main model and the one that identifies languages are loaded before the engine reports
ready, and any other model the first time a language needs it; media unused for their time
to live are removed every minute; SIGTERM stops taking requests and finishes the ones in
flight.
"""

import os
import signal
import sys
import threading

from . import capacity
from .catalogue import Catalogue, parse_routes, select
from .config import EngineConfig
from .engine import SpeechEngine
from .regions import EnergyDetector, SileroDetector
from .server import serve


def main() -> None:
    """Runs the engine until it is stopped."""
    config = EngineConfig.from_environment()
    selection = select(config.catalogue_file, config.model, config.language_model, parse_routes(config.language_routes), use_fake=config.model == "fake")
    plan = capacity.plan(config.memory_share, config.slots, config.threads_per_slot, config.batch_size, selection.memory_bytes, selection.slot_memory_bytes,
                         config.prepare_slots, config.downloads, config.analysis_threads, selection.analysis_on_slot_threads,
                         selection.analysis_memory_bytes)
    catalogue = Catalogue.build(selection, config.model_dir, plan.threads_per_slot, plan.slots, plan.batch_size, plan.analysis_threads, plan.prepare_slots)
    detector = EnergyDetector() if os.environ.get("ENGINE_DETECTOR") == "energy" else SileroDetector()
    engine = SpeechEngine(config, plan, catalogue, detector)
    ready = threading.Event()
    server = serve(engine, ready)
    print(f"[engine] {plan.describe()}", flush=True)

    def load() -> None:
        for model in dict.fromkeys([catalogue.default, catalogue.identifier]):
            model.load()
            print(f"[engine] model {model.name} loaded", flush=True)
        ready.set()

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
