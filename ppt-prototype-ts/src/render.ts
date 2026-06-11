/**
 * Deterministic renderer: deck spec + theme -> .pptx.
 *
 * The ONLY place that touches PowerPoint. To add a slide type, add a branch here AND a
 * matching entry in llm.DECK_TOOL so the model can emit it.
 *
 * Geometry mirrors the Python render.py (python-pptx) port: a 13.333 x 7.5in (16:9) canvas,
 * positions in inches, font sizes in points.
 */
import { existsSync } from "node:fs";
import pptxgen from "pptxgenjs";
import type { Bullet, Deck } from "./types";
import { defaultTheme, type Theme } from "./theme";

const W = 13.333; // slide width, inches
const H = 7.5; // slide height, inches

/** pptxgenjs wants hex colors with no leading '#'. */
function hex(c: string): string {
  return c.replace(/^#/, "").toUpperCase();
}

type TextOpts = pptxgen.TextPropsOptions;

function fmt(
  size: number,
  color: string,
  theme: Theme,
  bold = false,
): TextOpts {
  return { fontSize: size, color: hex(color), bold, fontFace: theme.font };
}

/** Build pptxgenjs bullet runs from spec bullets (size shrinks 2pt per indent level). */
function bulletRuns(items: Bullet[], theme: Theme): pptxgen.TextProps[] {
  return items.map((item) => {
    const text = typeof item === "string" ? item : item.text;
    const level = typeof item === "string" ? 0 : Math.min(item.level ?? 0, 4);
    return {
      text,
      options: {
        bullet: { indent: 15 },
        indentLevel: level,
        ...fmt(20 - 2 * level, theme.body, theme),
      },
    };
  });
}

export async function renderPptx(
  deck: Deck,
  path: string,
  theme: Theme = defaultTheme(),
): Promise<string> {
  const pptx = new pptxgen();
  pptx.defineLayout({ name: "WIDE", width: W, height: H });
  pptx.layout = "WIDE";

  for (const s of deck.slides ?? []) {
    const layout = s.layout ?? "bullets";
    const slide = pptx.addSlide();
    slide.background = { color: hex(theme.background) };

    if (layout === "cover") {
      addImageFitted(slide, s.image, 0, 0.5, W, 4.6);
      const runs: pptxgen.TextProps[] = [
        { text: s.title ?? "", options: { ...fmt(40, theme.title, theme, true), breakLine: true } },
      ];
      if (s.subtitle) runs.push({ text: s.subtitle, options: fmt(22, theme.subtitle, theme) });
      slide.addText(runs, { x: 0.8, y: 5.4, w: W - 1.6, h: 1.6, valign: "top", wrap: true });
      continue;
    }

    if (layout === "title") {
      const runs: pptxgen.TextProps[] = [
        { text: s.title ?? "", options: { ...fmt(44, theme.title, theme, true), breakLine: true } },
      ];
      if (s.subtitle) runs.push({ text: s.subtitle, options: fmt(22, theme.subtitle, theme) });
      slide.addText(runs, { x: 0.8, y: 2.6, w: W - 1.6, h: 2, valign: "top", wrap: true });
      continue;
    }

    if (layout === "section") {
      slide.addText(s.title ?? "", {
        x: 0.8,
        y: 3.0,
        w: W - 1.6,
        h: 1.5,
        valign: "middle",
        wrap: true,
        ...fmt(36, theme.accent, theme, true),
      });
      continue;
    }

    // content header (shared by bullets + two_column)
    slide.addText(s.title ?? "", {
      x: 0.8,
      y: 0.5,
      w: W - 1.6,
      h: 1,
      valign: "top",
      wrap: true,
      ...fmt(30, theme.body, theme, true),
    });

    if (layout === "two_column") {
      const colw = (W - 2.0) / 2;
      const cols: [number, string | undefined, Bullet[] | undefined][] = [
        [0.8, s.left_title, s.left],
        [0.8 + colw + 0.4, s.right_title, s.right],
      ];
      for (const [x, colTitle, items] of cols) {
        if (colTitle) {
          slide.addText(colTitle, {
            x,
            y: 1.7,
            w: colw,
            h: 0.6,
            wrap: true,
            ...fmt(22, theme.accent, theme, true),
          });
        }
        if (items && items.length) {
          slide.addText(bulletRuns(items, theme), {
            x,
            y: 2.3,
            w: colw,
            h: 4.4,
            valign: "top",
            wrap: true,
          });
        }
      }
    } else {
      // "bullets", optionally with a side image
      const hasImg = !!(s.image && existsSync(s.image));
      const textW = hasImg ? W / 2 - 1.0 : W - 1.6;
      slide.addText(bulletRuns(s.bullets ?? [], theme), {
        x: 0.8,
        y: 1.8,
        w: textW,
        h: 5.2,
        valign: "top",
        wrap: true,
      });
      if (hasImg) addImageFitted(slide, s.image, W / 2, 1.8, W / 2 - 0.8, 5.0);
    }
  }

  await pptx.writeFile({ fileName: path });
  return path;
}

/** Place an image inside a box, scaled to fit (contain), centered — only if the file exists. */
function addImageFitted(
  slide: pptxgen.Slide,
  img: string | undefined,
  x: number,
  y: number,
  boxW: number,
  boxH: number,
): void {
  if (!img || !existsSync(img)) return;
  slide.addImage({
    path: img,
    x,
    y,
    w: boxW,
    h: boxH,
    sizing: { type: "contain", w: boxW, h: boxH },
  });
}
