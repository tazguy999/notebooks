/**
 * End-to-end demo: data.json -> LLM deck spec -> pptxgenjs render -> output/deck.pptx.
 *
 * Run with `npm run demo`. Mirrors the Python notebook's core path (no brand/preview yet).
 * The default theme is used; brand inference is a later port.
 */
import "dotenv/config";
import { readFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { generateDeck } from "./llm";
import { renderPptx } from "./render";
import { initTelemetry } from "./telemetry";

async function main(): Promise<void> {
  if (process.env.PPTGEN_TELEMETRY === "1") {
    initTelemetry();
    console.log("· telemetry on (OTLP → " + (process.env.OTEL_EXPORTER_OTLP_ENDPOINT ?? "http://localhost:4318") + ")");
  }
  const data = JSON.parse(readFileSync(join(__dirname, "..", "data.json"), "utf8"));

  console.log("→ Generating deck spec from data.json …");
  const deck = await generateDeck(data);
  console.log(`  got "${deck.title}" — ${deck.slides.length} slides:`);
  for (const s of deck.slides) console.log(`    [${s.layout}] ${s.title}`);

  const outDir = join(__dirname, "..", "output");
  mkdirSync(outDir, { recursive: true });
  const outPath = join(outDir, "deck.pptx");

  console.log("→ Rendering .pptx …");
  await renderPptx(deck, outPath);
  console.log(`✓ Wrote ${outPath}`);
}

main().catch((err) => {
  console.error("✗ demo failed:", err);
  process.exit(1);
});
