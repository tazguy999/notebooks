/**
 * Deterministic brand extraction from a website.
 *
 * fetchBrand:      screenshot the page, rank colors by PIXEL-AREA dominance, derive a theme.
 * fetchHeroImage:  download the page's main image (og:image > twitter:image > largest <img>).
 *
 * Both are pure: they return values and never mutate global state — so they port cleanly to
 * a stateless container. sharp replaces Pillow/numpy; cheerio replaces BeautifulSoup.
 */
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import * as cheerio from "cheerio";
import sharp from "sharp";
import { grabUrl } from "./browser";
import type { Theme } from "./theme";

type RGB = [number, number, number];

const UA = { "User-Agent": "Mozilla/5.0" };
const GENERIC_FONTS = new Set([
  "sans-serif", "serif", "monospace", "system-ui", "-apple-system",
  "blinkmacsystemfont", "ui-sans-serif", "ui-serif", "cursive",
]);

const lum = ([r, g, b]: RGB): number => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const chroma = ([r, g, b]: RGB): number => Math.max(r, g, b) - Math.min(r, g, b);
const hexs = (rgb: RGB): string =>
  "#" + rgb.map((x) => Math.round(x).toString(16).padStart(2, "0").toUpperCase()).join("");

function pickFont(cssFamily: string): string {
  for (const tok of cssFamily.split(",")) {
    const name = tok.trim().replace(/^['"]|['"]$/g, "");
    if (name && !GENERIC_FONTS.has(name.toLowerCase())) return name;
  }
  return "Arial";
}

/** Return a Theme inferred from `url` by dominant pixels. Sets `_source` = url. */
export async function fetchBrand(
  url: string,
  viewport: [number, number] = [1280, 800],
  timeoutMs = 30_000,
): Promise<Theme> {
  const { png, font } = await grabUrl(url, viewport, timeoutMs);

  // Raw RGB pixels (drop alpha to match Pillow's .convert("RGB")).
  const { data, info } = await sharp(png)
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const ch = info.channels;

  // Quantize each channel to a multiple of 16 (== `//16*16`) and count by area.
  const counts = new Map<number, number>();
  for (let i = 0; i + 2 < data.length; i += ch) {
    const key = ((data[i] & 0xf0) << 16) | ((data[i + 1] & 0xf0) << 8) | (data[i + 2] & 0xf0);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const ranked: RGB[] = [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([key]): RGB => [(key >> 16) & 0xff, (key >> 8) & 0xff, key & 0xff]);
  const top = ranked.slice(0, 20);

  const background = ranked[0];
  const bgLum = lum(background);

  let accent: RGB | null =
    top.find((c) => chroma(c) >= 35 && Math.abs(lum(c) - bgLum) > 15) ?? null;
  let body: RGB = top.reduce(
    (best, c) => (Math.abs(lum(c) - bgLum) > Math.abs(lum(best) - bgLum) ? c : best),
    top[0],
  );
  if (Math.abs(lum(body) - bgLum) < 40) {
    body = bgLum > 128 ? [0x20, 0x20, 0x20] : [0xf2, 0xf2, 0xf2];
  }
  if (accent === null) accent = body;
  const title: RGB = Math.abs(lum(accent) - bgLum) > 25 ? accent : body;
  const subtitle: RGB = [
    Math.round(0.55 * body[0] + 0.45 * background[0]),
    Math.round(0.55 * body[1] + 0.45 * background[1]),
    Math.round(0.55 * body[2] + 0.45 * background[2]),
  ];

  return {
    background: hexs(background),
    title: hexs(title),
    body: hexs(body),
    subtitle: hexs(subtitle),
    accent: hexs(accent),
    font: pickFont(font),
    _source: url,
  };
}

function largestImg($: cheerio.CheerioAPI, base: string): string | null {
  let best: string | null = null;
  let bestArea = -1;
  $("img").each((_i, el) => {
    const src = $(el).attr("src") ?? $(el).attr("data-src");
    if (!src) return;
    const w = parseInt($(el).attr("width") ?? "0", 10) || 0;
    const h = parseInt($(el).attr("height") ?? "0", 10) || 0;
    const area = w * h;
    if (area >= bestArea) {
      best = new URL(src, base).href;
      bestArea = area;
    }
  });
  return best;
}

/** Download a page's main image and save it as PNG under destDir. Returns the path. */
export async function fetchHeroImage(
  url: string,
  destDir: string,
  filename = "hero",
): Promise<string> {
  await mkdir(destDir, { recursive: true });
  const html = await (await fetch(url, { headers: UA })).text();
  const $ = cheerio.load(html);

  let cand: string | null = null;
  const og = $('meta[property="og:image"]').attr("content");
  const tw = $('meta[name="twitter:image"]').attr("content");
  if (og) cand = new URL(og, url).href;
  else if (tw) cand = new URL(tw, url).href;
  cand = cand ?? largestImg($, url);
  if (!cand) throw new Error("no image found on the page");

  const raw = Buffer.from(await (await fetch(cand, { headers: UA })).arrayBuffer());
  const out = join(destDir, `${filename}.png`);
  try {
    await sharp(raw).removeAlpha().png().toFile(out);
  } catch (e) {
    throw new Error(`couldn't decode image ${cand} (${e})`);
  }
  return out;
}
