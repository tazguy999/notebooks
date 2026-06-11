"""Headless-Chromium helpers, safe to call from inside a running asyncio loop (Jupyter).

Playwright's *sync* API refuses to run inside an event loop, so every call is dispatched
to a short-lived worker thread (which has no loop). On Azure, base the container on
`mcr.microsoft.com/playwright/python` so Chromium + system libs are already present.
"""
from concurrent.futures import ThreadPoolExecutor


def _in_thread(fn, *args, **kwargs):
    with ThreadPoolExecutor(max_workers=1) as ex:
        return ex.submit(fn, *args, **kwargs).result()


def _grab_url(url, viewport, timeout_ms):
    from playwright.sync_api import sync_playwright
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={"width": viewport[0], "height": viewport[1]})
        page.goto(url, wait_until="networkidle", timeout=timeout_ms)
        png = page.screenshot(full_page=False)
        font = page.evaluate("getComputedStyle(document.body).fontFamily") or ""
        browser.close()
    return png, font


def grab_url(url, viewport=(1280, 800), timeout_ms=30000):
    """Return (png_bytes, computed_body_font) for a live URL (above-the-fold)."""
    return _in_thread(_grab_url, url, viewport, timeout_ms)


def _grab_html(html, width, height, full_page):
    from playwright.sync_api import sync_playwright
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={"width": width, "height": height},
                                device_scale_factor=2)
        page.set_content(html, wait_until="networkidle")
        page.wait_for_timeout(250)            # let webfonts settle
        png = page.screenshot(full_page=full_page)
        browser.close()
    return png


def grab_html(html, width=1280, height=720, full_page=True):
    """Render an HTML string and return a screenshot as png bytes."""
    return _in_thread(_grab_html, html, width, height, full_page)
