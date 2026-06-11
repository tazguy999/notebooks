"""Inline preview: render the deck SPEC to HTML and screenshot it with Chromium.

This previews the same spec + theme the .pptx is built from — NOT the literal .pptx bytes
(that would need LibreOffice). It's a second renderer kept geometrically close to render.py
so it's a faithful "what will the deck look like" view for fast iteration.
"""
import base64
import html
import io
from pathlib import Path

from PIL import Image as PILImage

from . import browser

# 16:9 like the .pptx (13.333in x 7.5in). Padding ~ 0.8in / 13.333in ≈ 6%.
SLIDE_W, SLIDE_H = 1280, 720


def _img_data_uri(path):
    try:
        buf = io.BytesIO()
        PILImage.open(path).convert("RGB").save(buf, format="PNG")
        return "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode()
    except Exception:
        return None


def _esc(s):
    return html.escape(str(s or ""))


def _bullets_html(items, theme):
    lis = []
    for it in items:
        text = it["text"] if isinstance(it, dict) else str(it)
        level = it.get("level", 0) if isinstance(it, dict) else 0
        lis.append(f'<li style="margin-left:{level*28}px;font-size:{28-level*3}px">{_esc(text)}</li>')
    return f'<ul class="bul">{"".join(lis)}</ul>'


def _slide_html(idx, s, theme):
    layout = s.get("layout", "bullets")
    num = f'<div class="num">{idx}</div>'
    title = _esc(s.get("title", ""))

    if layout == "cover":
        uri = _img_data_uri(s.get("image", "")) if s.get("image") else None
        img = (f'<div class="cover"><img src="{uri}"></div>' if uri
               else '<div class="cover muted">[no image]</div>')
        sub = f'<div class="sub">{_esc(s.get("subtitle",""))}</div>' if s.get("subtitle") else ""
        return f'<div class="slide">{num}{img}<div class="ttl cover-ttl">{title}</div>{sub}</div>'

    if layout == "title":
        sub = f'<div class="sub">{_esc(s.get("subtitle",""))}</div>' if s.get("subtitle") else ""
        return f'<div class="slide center">{num}<div class="ttl big">{title}</div>{sub}</div>'

    if layout == "section":
        return f'<div class="slide center">{num}<div class="ttl accent sec">{title}</div></div>'

    if layout == "two_column":
        def col(t, b):
            ct = f'<div class="coltitle">{_esc(s.get(t,""))}</div>' if s.get(t) else ""
            return f'<div class="col">{ct}{_bullets_html(s.get(b,[]), theme)}</div>'
        body = f'<div class="cols">{col("left_title","left")}{col("right_title","right")}</div>'
        return f'<div class="slide">{num}<div class="ttl bar">{title}</div>{body}</div>'

    # bullets (optionally with side image)
    uri = _img_data_uri(s.get("image", "")) if s.get("image") else None
    if uri:
        body = (f'<div class="split"><div class="half">{_bullets_html(s.get("bullets",[]), theme)}</div>'
                f'<div class="half"><img src="{uri}" class="side"></div></div>')
    else:
        body = _bullets_html(s.get("bullets", []), theme)
    return f'<div class="slide">{num}<div class="ttl bar">{title}</div>{body}</div>'


def deck_to_html(deck, theme):
    font = theme.get("font", "Arial")
    fam = font.replace(" ", "+")
    slides = "\n".join(_slide_html(i, s, theme) for i, s in enumerate(deck.get("slides", [])))
    return f"""<!doctype html><html><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family={fam}:wght@400;700&display=swap" rel="stylesheet">
<style>
  * {{ margin:0; box-sizing:border-box; }}
  body {{ background:#8a8a8a; font-family:'{font}',-apple-system,'Segoe UI',sans-serif; }}
  .slide {{ width:{SLIDE_W}px; height:{SLIDE_H}px; background:{theme['background']};
            position:relative; overflow:hidden; padding:60px 80px; margin:0 auto 24px;
            box-shadow:0 4px 18px rgba(0,0,0,.35); }}
  .slide.center {{ display:flex; flex-direction:column; justify-content:center; }}
  .num {{ position:absolute; top:14px; right:22px; font-size:13px; color:{theme['subtitle']}; }}
  .ttl {{ color:{theme['title']}; font-weight:700; }}
  .ttl.big {{ font-size:60px; }}
  .ttl.bar {{ font-size:40px; color:{theme['body']}; margin-bottom:26px; }}
  .ttl.accent, .accent {{ color:{theme['accent']}; }}
  .ttl.sec {{ font-size:48px; }}
  .ttl.cover-ttl {{ font-size:48px; margin-top:22px; }}
  .sub {{ color:{theme['subtitle']}; font-size:28px; margin-top:12px; }}
  .bul {{ list-style:disc; padding-left:34px; color:{theme['body']}; }}
  .bul li {{ margin:12px 0; line-height:1.3; }}
  .cols {{ display:flex; gap:48px; }} .col {{ flex:1; }}
  .coltitle {{ color:{theme['accent']}; font-weight:700; font-size:26px; margin-bottom:14px; }}
  .split {{ display:flex; gap:40px; }} .half {{ flex:1; display:flex; align-items:flex-start; }}
  .side {{ max-width:100%; max-height:420px; object-fit:contain; }}
  .cover {{ height:60%; display:flex; align-items:center; justify-content:center; }}
  .cover img {{ max-width:100%; max-height:100%; object-fit:contain; }}
  .muted {{ color:{theme['subtitle']}; font-size:22px; }}
</style></head><body>{slides}</body></html>"""


def preview_png(deck, theme):
    """Return PNG bytes: a vertical strip of all slides (16:9 each)."""
    return browser.grab_html(deck_to_html(deck, theme), width=SLIDE_W, height=SLIDE_H, full_page=True)


def preview(deck, theme, save_to=None):
    """Return an IPython Image for inline display in a notebook (and optionally save PNG)."""
    png = preview_png(deck, theme)
    if save_to:
        Path(save_to).write_bytes(png)
    from IPython.display import Image  # imported lazily; only needed in a notebook
    return Image(data=png)
