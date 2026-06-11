# PPT Prototype

```
data.json ─► LLM ─► deck spec (JSON) ─► render ─► deck.pptx
                          ▲                            │
   fetch_brand / fetch_hero_image (website tools)      │
                          └──── conversational revisions ◄┘
                          preview: spec ─► HTML ─► Chromium ─► inline PNG
```

The LLM emits a **structured deck spec** (validated via tool-use); a deterministic renderer
turns it into PowerPoint. **Content** is the LLM's job; **style** (`fetch_brand`) and **images**
(`fetch_hero_image`) are deterministic tools. An inline **preview** renders the same spec to
HTML and screenshots it with Chromium, so you can iterate without opening PowerPoint.

## Setup

```bash
pip install -r requirements.txt
playwright install chromium          # headless browser for fetch_brand + preview
cp .env.example .env                  # then edit .env and paste your real key
jupyter lab ppt_prototype.ipynb
```

Secrets live in a folder-local `.env` (gitignored), loaded by the notebook via `python-dotenv`.

## Layout

```
pptgen/                 importable package (lifts into a FastAPI service)
  theme.py              DEFAULT_THEME
  browser.py            asyncio-safe headless-Chromium helpers (URL / HTML screenshots)
  brand.py              fetch_brand (dominant-pixel theme), fetch_hero_image — pure, no globals
  render.py             render_pptx(spec, path, theme) — the only code touching .pptx
  preview.py            spec -> HTML -> Chromium PNG (inline preview)
  llm.py                DECK_TOOL schema, SYSTEM, generate_deck, revise_deck (lazy client)
  telemetry.py          init_telemetry() — auto-instrument Anthropic SDK, export OTLP traces
  routing.py            classify a chat message -> theme / cover / content
  progress.py           Spinner
  session.py            DeckSession — holds deck/history/theme + all operations
  chat.py               run_chat(session) — interactive loop
ppt_prototype.ipynb     thin driver: build a DeckSession and call its methods
data.json               source facts (swap for your own)
output/                 generated .pptx (+ downloaded image assets)
```

## Using it

```python
import pptgen, json
s = pptgen.DeckSession(data=json.load(open("data.json")))
s.generate();              s.preview()      # initial deck
s.revise("tighten the traction slide");  s.preview()
s.set_theme_from("https://example.com");  s.preview()   # restyle from a site
s.add_cover(url="https://example.com");   s.preview()   # cover from the site's main image
pptgen.run_chat(s)                                       # conversational loop
```

## Theming & images

`fetch_brand(url)` screenshots a page, ranks colors by **pixel-area dominance**, and derives a
theme (background, accent, text, font). `fetch_hero_image(url)` grabs the site's main image
(og:image → twitter:image → largest `<img>`). Both are deterministic — the LLM never picks
colors or supplies binaries — but the schema knows about `cover`/`image`, so they survive
content revisions.

## Preview fidelity

The preview renders the deck **spec** (not the literal `.pptx`). It's a second renderer kept
geometrically close to `render.py`. For a pixel-exact render of the actual file, swap in a
LibreOffice `soffice --headless --convert-to pdf` step.

## Telemetry

The notebook auto-instruments every Anthropic call (model, prompts/completions, token usage,
latency) and exports OpenTelemetry traces — no changes to `llm.py`. `pptgen/telemetry.py`'s
`init_telemetry()` is idempotent and runs from cell 2b.

Start a local backend (one container = traces + metrics + logs in Grafana):

```bash
docker run -d --name otel-lgtm -p 3000:3000 -p 4317:4317 -p 4318:4318 grafana/otel-lgtm
# Grafana: http://localhost:3000 → Explore → Tempo (traces).  service.name = ppt-prototype-notebook
```

Claude Code's own session telemetry (token/cost/tool metrics) can export to the **same**
backend — set in `~/.claude/settings.json` under `env`: `CLAUDE_CODE_ENABLE_TELEMETRY=1`,
`OTEL_METRICS_EXPORTER=otlp`, `OTEL_LOGS_EXPORTER=otlp`, `OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4317`
(takes effect on Claude Code restart).

**Azure lift:** swap `OTEL_EXPORTER_OTLP_ENDPOINT` for Azure Monitor's OTLP endpoint — the
spans are unchanged. Content capture (prompt/completion text) is on by default; gate it for PII.

## Where to expand

- **New layouts**: add a branch in `render.py` **and** `preview.py`, plus an entry in `DECK_TOOL`.
- **Gradients / full-bleed covers**: raw XML in `render.py` (CSS in the preview is trivial).
- **Azure Container Apps**: base on `mcr.microsoft.com/playwright/python`; wrap `DeckSession`
  in FastAPI (`verbose=False`); move `output_dir` → Blob Storage and `deck`/`history`/`theme`
  → Redis/Cosmos; secrets via Key Vault + managed identity.
