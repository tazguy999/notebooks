/**
 * Inline preview: render the deck SPEC to HTML and screenshot it with Chromium.
 *
 * This previews the same spec + theme the .pptx is built from — NOT the literal .pptx bytes
 * (that would need LibreOffice). It's a second renderer kept geometrically close to render.ts
 * so it's a faithful "what will the deck look like" view for fast iteration.
 *
 * In Node there's no IPython display, so preview() returns the PNG Buffer (and optionally
 * writes it to disk); a notebook front-end or HTTP handler decides how to show it.
 */
import { writeFile } from "node:fs/promises";
import sharp from "sharp";
import { grabHtml } from "./browser";
import type { Bullet, Deck, Slide } from "./types";
import type { Theme } from "./theme";

// 16:9 like the .pptx (13.333in x 7.5in). Padding ~ 0.8in / 13.333in ≈ 6%.
const SLIDE_W = 1280;
const SLIDE_H = 720;

async function imgDataUri(path: string): Promise<string | null> {
  try {
    const buf = await sharp(path).removeAlpha().png().toBuffer();
    return "data:image/png;base64," + buf.toString("base64");
  } catch {
    return null;
  }
}

function esc(s: unknown): string {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function bulletsHtml(items: Bullet[]): string {
  const lis = items.map((it) => {
    const text = typeof it === "string" ? it : it.text;
    const level = typeof it === "string" ? 0 : it.level ?? 0;
    return `<li style="margin-left:${level * 28}px;font-size:${28 - level * 3}px">${esc(text)}</li>`;
  });
  return `<ul class="bul">${lis.join("")}</ul>`;
}

function slideHtml(idx: number, s: Slide, uris: Map<string, string | null>): string {
  const layout = s.layout ?? "bullets";
  const num = `<div class="num">${idx}</div>`;
  const title = esc(s.title ?? "");
  const uri = s.image ? uris.get(s.image) ?? null : null;

  if (layout === "cover") {
    const img = uri
      ? `<div class="cover"><img src="${uri}"></div>`
      : '<div class="cover muted">[no image]</div>';
    const sub = s.subtitle ? `<div class="sub">${esc(s.subtitle)}</div>` : "";
    return `<div class="slide">${num}${img}<div class="ttl cover-ttl">${title}</div>${sub}</div>`;
  }

  if (layout === "title") {
    const sub = s.subtitle ? `<div class="sub">${esc(s.subtitle)}</div>` : "";
    return `<div class="slide center">${num}<div class="ttl big">${title}</div>${sub}</div>`;
  }

  if (layout === "section") {
    return `<div class="slide center">${num}<div class="ttl accent sec">${title}</div></div>`;
  }

  if (layout === "two_column") {
    const col = (t?: string, items?: Bullet[]) => {
      const ct = t ? `<div class="coltitle">${esc(t)}</div>` : "";
      return `<div class="col">${ct}${bulletsHtml(items ?? [])}</div>`;
    };
    const body = `<div class="cols">${col(s.left_title, s.left)}${col(s.right_title, s.right)}</div>`;
    return `<div class="slide">${num}<div class="ttl bar">${title}</div>${body}</div>`;
  }

  // bullets (optionally with side image)
  const body = uri
    ? `<div class="split"><div class="half">${bulletsHtml(s.bullets ?? [])}</div>` +
      `<div class="half"><img src="${uri}" class="side"></div></div>`
    : bulletsHtml(s.bullets ?? []);
  return `<div class="slide">${num}<div class="ttl bar">${title}</div>${body}</div>`;
}

export async function deckToHtml(deck: Deck, theme: Theme): Promise<string> {
  // Resolve each referenced image once (async sharp -> data URI).
  const uris = new Map<string, string | null>();
  for (const s of deck.slides ?? []) {
    if (s.image && !uris.has(s.image)) uris.set(s.image, await imgDataUri(s.image));
  }
  const slides = (deck.slides ?? []).map((s, i) => slideHtml(i, s, uris)).join("\n");
  const font = theme.font || "Arial";
  const fam = font.replace(/ /g, "+");

  return `<!doctype html><html><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=${fam}:wght@400;700&display=swap" rel="stylesheet">
<style>
  * { margin:0; box-sizing:border-box; }
  body { background:#8a8a8a; font-family:'${font}',-apple-system,'Segoe UI',sans-serif; }
  .slide { width:${SLIDE_W}px; height:${SLIDE_H}px; background:${theme.background};
           position:relative; overflow:hidden; padding:60px 80px; margin:0 auto 24px;
           box-shadow:0 4px 18px rgba(0,0,0,.35); }
  .slide.center { display:flex; flex-direction:column; justify-content:center; }
  .num { position:absolute; top:14px; right:22px; font-size:13px; color:${theme.subtitle}; }
  .ttl { color:${theme.title}; font-weight:700; }
  .ttl.big { font-size:60px; }
  .ttl.bar { font-size:40px; color:${theme.body}; margin-bottom:26px; }
  .ttl.accent, .accent { color:${theme.accent}; }
  .ttl.sec { font-size:48px; }
  .ttl.cover-ttl { font-size:48px; margin-top:22px; }
  .sub { color:${theme.subtitle}; font-size:28px; margin-top:12px; }
  .bul { list-style:disc; padding-left:34px; color:${theme.body}; }
  .bul li { margin:12px 0; line-height:1.3; }
  .cols { display:flex; gap:48px; } .col { flex:1; }
  .coltitle { color:${theme.accent}; font-weight:700; font-size:26px; margin-bottom:14px; }
  .split { display:flex; gap:40px; } .half { flex:1; display:flex; align-items:flex-start; }
  .side { max-width:100%; max-height:420px; object-fit:contain; }
  .cover { height:60%; display:flex; align-items:center; justify-content:center; }
  .cover img { max-width:100%; max-height:100%; object-fit:contain; }
  .muted { color:${theme.subtitle}; font-size:22px; }
</style></head><body>${slides}</body></html>`;
}

/** PNG bytes: a vertical strip of all slides (16:9 each). */
export async function previewPng(deck: Deck, theme: Theme): Promise<Buffer> {
  return grabHtml(await deckToHtml(deck, theme), SLIDE_W, SLIDE_H, true);
}

/** Return PNG bytes for inline display; optionally also write them to `saveTo`. */
export async function preview(deck: Deck, theme: Theme, saveTo?: string): Promise<Buffer> {
  const png = await previewPng(deck, theme);
  if (saveTo) await writeFile(saveTo, png);
  return png;
}
