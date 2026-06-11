"""Deterministic brand extraction from a website.

fetch_brand:       screenshot the page, rank colors by PIXEL-AREA dominance, derive a theme.
fetch_hero_image:  download the page's main image (og:image > twitter:image > largest <img>).

Both are pure: they return values and never mutate global state — so they port cleanly to
a stateless container.
"""
import io
from pathlib import Path
from urllib.parse import urljoin

import numpy as np
import requests
from bs4 import BeautifulSoup
from PIL import Image

from . import browser

_UA = {"User-Agent": "Mozilla/5.0"}
_GENERIC_FONTS = {"sans-serif", "serif", "monospace", "system-ui", "-apple-system",
                  "blinkmacsystemfont", "ui-sans-serif", "ui-serif", "cursive"}


def _lum(rgb):                       # perceptual luminance 0..255
    r, g, b = (int(x) for x in rgb)
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def _chroma(rgb):                    # colorfulness 0..255 (0 = grey)
    r, g, b = (int(x) for x in rgb)
    return max(r, g, b) - min(r, g, b)


def _hexs(rgb):
    return "#%02X%02X%02X" % (int(rgb[0]), int(rgb[1]), int(rgb[2]))


def _pick_font(css_family):
    for tok in css_family.split(","):
        name = tok.strip().strip("'\"")
        if name and name.lower() not in _GENERIC_FONTS:
            return name
    return "Arial"


def fetch_brand(url, viewport=(1280, 800), timeout_ms=30000):
    """Return a theme dict inferred from `url` by dominant pixels. Adds `_source`: url."""
    png, css_font = browser.grab_url(url, viewport, timeout_ms)

    arr = np.array(Image.open(io.BytesIO(png)).convert("RGB")).reshape(-1, 3)
    quant = (arr // 16 * 16)                              # merge near-identical shades
    colors, counts = np.unique(quant, axis=0, return_counts=True)
    order = counts.argsort()[::-1]
    ranked = [(colors[i], counts[i]) for i in order]
    top = ranked[:20]

    background = ranked[0][0]
    bg_lum = _lum(background)

    accent = next((c for c, _ in top if _chroma(c) >= 35 and abs(_lum(c) - bg_lum) > 15), None)
    body = max(top, key=lambda cc: abs(_lum(cc[0]) - bg_lum))[0]
    if abs(_lum(body) - bg_lum) < 40:
        body = (0x20, 0x20, 0x20) if bg_lum > 128 else (0xF2, 0xF2, 0xF2)
    if accent is None:
        accent = body
    title = accent if abs(_lum(accent) - bg_lum) > 25 else body
    subtitle = tuple(int(0.55 * b + 0.45 * g) for b, g in zip(body, background))

    return {
        "background": _hexs(background),
        "title":      _hexs(title),
        "body":       _hexs(body),
        "subtitle":   _hexs(subtitle),
        "accent":     _hexs(accent),
        "font":       _pick_font(css_font),
        "_source":    url,
    }


def _largest_img(soup, base):
    best, best_area = None, -1
    for im in soup.find_all("img"):
        src = im.get("src") or im.get("data-src")
        if not src:
            continue
        try:
            area = int(im.get("width", 0)) * int(im.get("height", 0))
        except ValueError:
            area = 0
        if area >= best_area:
            best, best_area = urljoin(base, src), area
    return best


def fetch_hero_image(url, dest_dir, filename="hero"):
    """Download a page's main image and save it as PNG under dest_dir. Returns the path."""
    dest = Path(dest_dir)
    dest.mkdir(parents=True, exist_ok=True)
    soup = BeautifulSoup(requests.get(url, timeout=20, headers=_UA).text, "html.parser")
    cand = None
    for attrs in ({"property": "og:image"}, {"name": "twitter:image"}):
        m = soup.find("meta", attrs=attrs)
        if m and m.get("content"):
            cand = urljoin(url, m["content"]); break
    cand = cand or _largest_img(soup, url)
    if not cand:
        raise RuntimeError("no image found on the page")
    raw = requests.get(cand, timeout=30, headers=_UA).content
    out = dest / f"{filename}.png"
    try:
        Image.open(io.BytesIO(raw)).convert("RGB").save(out)
    except Exception as e:
        raise RuntimeError(f"couldn't decode image {cand} ({e})")
    return str(out)
