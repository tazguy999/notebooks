"""Classify a free-text chat message into an action.

Returns (kind, arg):
  ("theme", url)      restyle from a website
  ("cover", url)      add a cover slide from a site's main image
  ("undo", None)      revert
  ("quit", None)      end session
  ("content", msg)    LLM content revision (the default)
"""
import re

URL_RE = re.compile(r"https?://[^\s]+")
STYLE_RE = re.compile(r"\b(theme|brand|colou?rs?|palette|fonts?|styl\w*|match)\b|looks? like", re.I)
COVER_RE = re.compile(r"\b(cover|hero)\b|main image|image from|logo|p(?:hoto|icture) from", re.I)


def _first_url(msg):
    m = URL_RE.search(msg)
    return m.group(0).rstrip(".,)") if m else None


def classify(msg):
    cmd = msg.strip().lower()
    if cmd in {"q", "quit", "exit"}:
        return "quit", None
    if cmd == "undo":
        return "undo", None
    if cmd.startswith("theme "):
        return "theme", msg.split(None, 1)[1].strip()
    if cmd.startswith("cover "):
        return "cover", msg.split(None, 1)[1].strip()

    url = _first_url(msg)
    if url:
        if COVER_RE.search(msg):
            return "cover", url
        if STYLE_RE.search(msg) or msg.strip() == url:
            return "theme", url
    return "content", msg
