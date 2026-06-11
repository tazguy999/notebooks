"""DeckSession — stateful orchestration over the pure modules.

Holds deck + history + theme and exposes the operations the notebook (and, later, a FastAPI
service) drive. `verbose=True` shows spinners/outlines for interactive use; set it False on a
server. For Azure, the in-memory `deck`/`history`/`theme` here are exactly what would move to
Redis/Cosmos, and `output_dir` is what would become Blob Storage.
"""
from pathlib import Path

from . import brand, llm
from .progress import Spinner, nullspin
from .render import render_pptx
from .theme import default_theme


class DeckSession:
    def __init__(self, data=None, theme=None, output_dir="output", verbose=True):
        self.data = data
        self.theme = theme or default_theme()
        self.output_dir = Path(output_dir)
        self.output_dir.mkdir(parents=True, exist_ok=True)
        self.deck = None
        self.history = []
        self.verbose = verbose

    # -- internal helpers -------------------------------------------------
    def _spin(self, label):
        return Spinner(label) if self.verbose else nullspin(label)

    def _commit(self, deck, name="deck.pptx"):
        self.deck = deck
        self.history.append(deck)
        return self.save(name)

    def _outline(self):
        if not self.verbose or not self.deck:
            return
        print(f"  {len(self.deck['slides'])} slides:")
        for i, s in enumerate(self.deck["slides"]):
            print(f"    {i:>2} [{s['layout']:<10}] {s.get('title','')}")

    # -- operations -------------------------------------------------------
    def generate(self):
        with self._spin("generating deck"):
            deck = llm.generate_deck(self.data)
        self.deck, self.history = deck, [deck]
        p = self.save(); self._outline(); return p

    def revise(self, instruction):
        with self._spin("applying revision"):
            deck = llm.revise_deck(self.deck, instruction)
        p = self._commit(deck); self._outline(); return p

    def set_theme_from(self, url):
        with self._spin(f"reading brand from {url}"):
            self.theme = brand.fetch_brand(url)
        if self.verbose:
            print("  theme:", {k: v for k, v in self.theme.items() if k != "_source"})
        return self.save()

    def add_cover(self, url=None, image=None, title=None, subtitle=None):
        with self._spin("fetching main image" if url else "adding cover"):
            img = image or (brand.fetch_hero_image(url, self.output_dir / "assets") if url else None)
        base_title = title or (self.deck["slides"][0].get("title") if self.deck else "Cover")
        cover = {"layout": "cover", "title": base_title, "image": img}
        if subtitle:
            cover["subtitle"] = subtitle
        deck = {**self.deck, "slides": [cover] + self.deck["slides"]}
        p = self._commit(deck); self._outline(); return p

    def undo(self):
        if len(self.history) > 1:
            self.history.pop()
            self.deck = self.history[-1]
            return self.save()
        if self.verbose:
            print("  nothing to undo.")
        return None

    def save(self, name="deck.pptx"):
        return render_pptx(self.deck, self.output_dir / name, self.theme)

    def preview(self, save_to=None):
        from .preview import preview as _preview   # lazy: pulls in IPython only when used
        return _preview(self.deck, self.theme, save_to=save_to)
