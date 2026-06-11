"""Tiny progress spinner for interactive (notebook) use. No-op contexts elsewhere."""
import itertools
import threading
import time
from contextlib import contextmanager


class Spinner:
    """Prints an elapsed-seconds line on a background thread so long calls look alive."""

    def __init__(self, label):
        self.label = label
        self._stop = threading.Event()

    def __enter__(self):
        self._start = time.time()

        def run():
            for i in itertools.count():
                if self._stop.is_set():
                    break
                print(f"\r  ⏳ {self.label}… {i}s", end="", flush=True)
                self._stop.wait(1)

        self._t = threading.Thread(target=run, daemon=True)
        self._t.start()
        return self

    def __exit__(self, *exc):
        self._stop.set()
        self._t.join()
        print(f"\r  ✅ {self.label} — {time.time() - self._start:.1f}s" + " " * 12)


@contextmanager
def nullspin(label=None):
    yield
