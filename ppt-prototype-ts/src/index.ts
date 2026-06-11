/**
 * pptgen-ts — JSON data -> LLM deck spec -> pptxgenjs render, with website brand/image tools.
 *
 * Pure modules (render, brand, llm, preview, routing) + a stateful DeckSession orchestrator.
 * Designed to lift into an Azure Functions handler (Linux, Node).
 */
export { DEFAULT_THEME, defaultTheme, type Theme } from "./theme";
export type { Deck, Slide, Bullet, Layout } from "./types";
export { renderPptx } from "./render";
export { fetchBrand, fetchHeroImage } from "./brand";
export { grabUrl, grabHtml } from "./browser";
export { generateDeck, reviseDeck, DECK_TOOL } from "./llm";
export { classify, type Route, type RouteKind } from "./routing";
export { deckToHtml, previewPng, preview } from "./preview";
export { DeckSession, type SessionOpts } from "./session";
export { runChat } from "./chat";
export { initTelemetry, type TelemetryOpts } from "./telemetry";

