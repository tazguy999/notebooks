"""pptgen — JSON data -> LLM deck spec -> python-pptx render, with website brand/image tools.

Pure modules (render, brand, llm, preview, routing) + a stateful DeckSession orchestrator.
Designed to lift out of the notebook into a FastAPI service on Azure Container Apps.
"""
from .theme import DEFAULT_THEME, default_theme
from .render import render_pptx
from .brand import fetch_brand, fetch_hero_image
from .llm import generate_deck, revise_deck, DECK_TOOL, SYSTEM, MODEL
from .routing import classify
from .session import DeckSession
from .chat import run_chat

__all__ = [
    "DEFAULT_THEME", "default_theme", "render_pptx", "fetch_brand", "fetch_hero_image",
    "generate_deck", "revise_deck", "DECK_TOOL", "SYSTEM", "MODEL",
    "classify", "DeckSession", "run_chat",
]
# preview is imported lazily (pulls in IPython) via DeckSession.preview() / pptgen.preview
