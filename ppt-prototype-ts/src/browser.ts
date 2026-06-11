/**
 * Headless-Chromium helpers.
 *
 * Node's Playwright async API runs natively in the event loop, so (unlike the Python
 * notebook, which dispatched to a worker thread to dodge Jupyter's running loop) these are
 * just plain async functions. On Azure, base the container on
 * `mcr.microsoft.com/playwright:vX.Y.Z-jammy` so Chromium + system libs are already present.
 */
import { chromium } from "playwright";

/** Return { png, font } for a live URL (above-the-fold) — screenshot + computed body font. */
export async function grabUrl(
  url: string,
  viewport: [number, number] = [1280, 800],
  timeoutMs = 30_000,
): Promise<{ png: Buffer; font: string }> {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({
      viewport: { width: viewport[0], height: viewport[1] },
    });
    await page.goto(url, { waitUntil: "networkidle", timeout: timeoutMs });
    const png = await page.screenshot({ fullPage: false });
    // Pass as a string (evaluated in the browser) so no Node-side DOM lib is required —
    // matches the Python port and keeps this compilable under tslab's default tsconfig.
    const font =
      ((await page.evaluate("getComputedStyle(document.body).fontFamily")) as string) || "";
    return { png, font };
  } finally {
    await browser.close();
  }
}

/** Render an HTML string and return a screenshot as png bytes (2x device scale). */
export async function grabHtml(
  html: string,
  width = 1280,
  height = 720,
  fullPage = true,
): Promise<Buffer> {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({
      viewport: { width, height },
      deviceScaleFactor: 2,
    });
    await page.setContent(html, { waitUntil: "networkidle" });
    await page.waitForTimeout(250); // let webfonts settle
    return await page.screenshot({ fullPage });
  } finally {
    await browser.close();
  }
}
