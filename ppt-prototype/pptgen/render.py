"""Deterministic renderer: deck spec (dict) + theme -> .pptx.

The ONLY place that touches PowerPoint. To add a slide type, add a branch here AND a
matching entry in llm.DECK_TOOL so the model can emit it.
"""
from pathlib import Path

from PIL import Image as PILImage
from pptx import Presentation
from pptx.util import Inches, Pt
from pptx.dml.color import RGBColor
from pptx.enum.text import MSO_ANCHOR

from .theme import default_theme


def _hex(c):
    c = c.lstrip("#")
    return RGBColor(int(c[0:2], 16), int(c[2:4], 16), int(c[4:6], 16))


def _fmt(run, size, color, theme, bold=False):
    run.font.size = Pt(size)
    run.font.bold = bold
    run.font.color.rgb = _hex(color)
    run.font.name = theme["font"]


def _styled(tf, text, size, color, theme, bold=False):
    tf.word_wrap = True
    tf.text = text
    _fmt(tf.paragraphs[0].runs[0], size, color, theme, bold)


def _bullets(tf, items, theme):
    tf.word_wrap = True
    first = True
    for item in items:
        text = item["text"] if isinstance(item, dict) else str(item)
        level = item.get("level", 0) if isinstance(item, dict) else 0
        p = tf.paragraphs[0] if first else tf.add_paragraph()
        first = False
        p.text = text
        p.level = min(int(level), 4)
        for r in p.runs:
            _fmt(r, 20 - 2 * p.level, theme["body"], theme)


def _add_fitted_picture(slide, img, x, y, box_w, box_h):
    """Place an image inside a box, scaled to fit (contain), centered."""
    iw, ih = PILImage.open(img).size
    scale = min(box_w / iw, box_h / ih)
    w, h = int(iw * scale), int(ih * scale)
    return slide.shapes.add_picture(img, int(x + (box_w - w) / 2), int(y + (box_h - h) / 2), w, h)


def render_pptx(deck, path, theme=None):
    theme = theme or default_theme()
    prs = Presentation()
    prs.slide_width, prs.slide_height = Inches(13.333), Inches(7.5)
    blank = prs.slide_layouts[6]
    W = prs.slide_width

    for s in deck.get("slides", []):
        layout = s.get("layout", "bullets")
        slide = prs.slides.add_slide(blank)

        slide.background.fill.solid()
        slide.background.fill.fore_color.rgb = _hex(theme["background"])

        if layout == "cover":
            img = s.get("image")
            if img and Path(img).exists():
                _add_fitted_picture(slide, img, 0, Inches(0.5), W, Inches(4.6))
            box = slide.shapes.add_textbox(Inches(0.8), Inches(5.4), W - Inches(1.6), Inches(1.6))
            _styled(box.text_frame, s.get("title", ""), 40, theme["title"], theme, bold=True)
            if s.get("subtitle"):
                p = box.text_frame.add_paragraph(); p.text = s["subtitle"]
                _fmt(p.runs[0], 22, theme["subtitle"], theme)
            continue

        if layout == "title":
            box = slide.shapes.add_textbox(Inches(0.8), Inches(2.6), W - Inches(1.6), Inches(2))
            _styled(box.text_frame, s.get("title", ""), 44, theme["title"], theme, bold=True)
            if s.get("subtitle"):
                p = box.text_frame.add_paragraph(); p.text = s["subtitle"]
                _fmt(p.runs[0], 22, theme["subtitle"], theme)
            continue

        if layout == "section":
            box = slide.shapes.add_textbox(Inches(0.8), Inches(3.0), W - Inches(1.6), Inches(1.5))
            box.text_frame.vertical_anchor = MSO_ANCHOR.MIDDLE
            _styled(box.text_frame, s.get("title", ""), 36, theme["accent"], theme, bold=True)
            continue

        tbox = slide.shapes.add_textbox(Inches(0.8), Inches(0.5), W - Inches(1.6), Inches(1))
        _styled(tbox.text_frame, s.get("title", ""), 30, theme["body"], theme, bold=True)

        if layout == "two_column":
            colw = (W - Inches(2.0)) / 2
            for x, key_t, key_b in [(Inches(0.8), "left_title", "left"),
                                    (Inches(0.8) + colw + Inches(0.4), "right_title", "right")]:
                if s.get(key_t):
                    cbox = slide.shapes.add_textbox(x, Inches(1.7), colw, Inches(0.6))
                    _styled(cbox.text_frame, s[key_t], 22, theme["accent"], theme, bold=True)
                items = s.get(key_b, [])
                if items:
                    bbox = slide.shapes.add_textbox(x, Inches(2.3), colw, Inches(4.4))
                    _bullets(bbox.text_frame, items, theme)
        else:  # "bullets", optionally with a side image
            img = s.get("image")
            has_img = bool(img and Path(img).exists())
            text_w = (W / 2 - Inches(1.0)) if has_img else (W - Inches(1.6))
            bbox = slide.shapes.add_textbox(Inches(0.8), Inches(1.8), text_w, Inches(5.2))
            _bullets(bbox.text_frame, s.get("bullets", []), theme)
            if has_img:
                _add_fitted_picture(slide, img, W / 2, Inches(1.8), W / 2 - Inches(0.8), Inches(5.0))

    prs.save(str(path))
    return path
