"""LLM layer — the model emits a deck spec via forced tool-use (always valid JSON).

DECK_TOOL is the single source of truth for the spec shape; extend it in lockstep with
render.render_pptx when you add layouts. The Anthropic client is created lazily so importing
this module never requires a key (useful in tests / build steps).
"""
import json
import os

from anthropic import Anthropic

MODEL = os.environ.get("PPTGEN_MODEL", "claude-sonnet-4-6")
REQUEST_TIMEOUT = 120   # seconds; hard cap on a single API call

_client = None


def get_client():
    global _client
    if _client is None:
        _client = Anthropic()           # reads ANTHROPIC_API_KEY from the environment
    return _client


DECK_TOOL = {
    "name": "emit_deck",
    "description": "Return the full PowerPoint deck specification.",
    "input_schema": {
        "type": "object",
        "properties": {
            "title": {"type": "string", "description": "Internal deck title."},
            "slides": {
                "type": "array",
                "items": {
                    "type": "object",
                    "properties": {
                        "layout": {"type": "string",
                                    "enum": ["title", "section", "bullets", "two_column", "cover"]},
                        "title": {"type": "string"},
                        "subtitle": {"type": "string", "description": "title/cover layout only"},
                        "bullets": {"type": "array", "items": {"type": "string"},
                                     "description": "bullets layout"},
                        "left_title": {"type": "string"},
                        "left": {"type": "array", "items": {"type": "string"}},
                        "right_title": {"type": "string"},
                        "right": {"type": "array", "items": {"type": "string"}},
                        "image": {"type": "string",
                                   "description": "Local image file path, set by tools. "
                                                  "Preserve existing values EXACTLY; never invent a path."},
                    },
                    "required": ["layout", "title"],
                },
            },
        },
        "required": ["title", "slides"],
    },
}

SYSTEM = (
    "You are a presentation designer. You build concise, investor-grade slide decks. "
    "Always respond by calling emit_deck. Rules: open with a `title` (or `cover`) slide; "
    "keep each bullets slide to <=5 short bullets; prefer concrete numbers from the data; "
    "use `section` slides to break up major parts; use `two_column` for comparisons. "
    "Never invent facts that aren't supported by the provided data. "
    "IMPORTANT: if a slide already has an `image` path or `layout: cover`, preserve those "
    "fields verbatim — never create, change, or remove image paths yourself."
)


def _emit_deck(messages):
    resp = get_client().messages.create(
        model=MODEL,
        max_tokens=4096,
        system=SYSTEM,
        tools=[DECK_TOOL],
        tool_choice={"type": "tool", "name": "emit_deck"},
        messages=messages,
        timeout=REQUEST_TIMEOUT,
    )
    for block in resp.content:
        if block.type == "tool_use" and block.name == "emit_deck":
            deck = block.input
            if not deck.get("slides"):
                raise ValueError("Model returned a deck with no slides.")
            return deck
    raise RuntimeError("Model did not return a deck.")


def generate_deck(data):
    return _emit_deck([{
        "role": "user",
        "content": "Build a minimal slide deck from this data:\n\n" + json.dumps(data, indent=2),
    }])


def revise_deck(deck, instruction):
    return _emit_deck([{
        "role": "user",
        "content": ("Here is the current deck spec:\n\n" + json.dumps(deck, indent=2) +
                    "\n\nApply this revision and return the COMPLETE updated deck "
                    "(not a diff):\n\n" + instruction),
    }])
