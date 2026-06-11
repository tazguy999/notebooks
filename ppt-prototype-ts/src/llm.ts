/**
 * LLM layer — the model emits a deck spec via forced tool-use (always valid JSON).
 *
 * DECK_TOOL is the single source of truth for the spec shape; extend it in lockstep with
 * render.renderPptx when you add layouts. The Anthropic client is created lazily so importing
 * this module never requires a key (useful in tests / build steps).
 */
import Anthropic from "@anthropic-ai/sdk";
import type { Deck } from "./types";

const MODEL = process.env.PPTGEN_MODEL ?? "claude-sonnet-4-6";
const REQUEST_TIMEOUT = 120_000; // ms; hard cap on a single API call
const MAX_TOKENS = 4096;

let _client: Anthropic | null = null;

function getClient(): Anthropic {
  if (_client === null) {
    _client = new Anthropic(); // reads ANTHROPIC_API_KEY from the environment
  }
  return _client;
}

export const DECK_TOOL: Anthropic.Tool = {
  name: "emit_deck",
  description: "Return the full PowerPoint deck specification.",
  input_schema: {
    type: "object",
    properties: {
      title: { type: "string", description: "Internal deck title." },
      slides: {
        type: "array",
        items: {
          type: "object",
          properties: {
            layout: {
              type: "string",
              enum: ["title", "section", "bullets", "two_column", "cover"],
            },
            title: { type: "string" },
            subtitle: { type: "string", description: "title/cover layout only" },
            bullets: {
              type: "array",
              items: { type: "string" },
              description: "bullets layout",
            },
            left_title: { type: "string" },
            left: { type: "array", items: { type: "string" } },
            right_title: { type: "string" },
            right: { type: "array", items: { type: "string" } },
            image: {
              type: "string",
              description:
                "Local image file path, set by tools. " +
                "Preserve existing values EXACTLY; never invent a path.",
            },
          },
          required: ["layout", "title"],
        },
      },
    },
    required: ["title", "slides"],
  },
};

const SYSTEM =
  "You are a presentation designer. You build concise, investor-grade slide decks. " +
  "Always respond by calling emit_deck. Rules: open with a `title` (or `cover`) slide; " +
  "keep each bullets slide to <=5 short bullets; prefer concrete numbers from the data; " +
  "use `section` slides to break up major parts; use `two_column` for comparisons. " +
  "Never invent facts that aren't supported by the provided data. " +
  "IMPORTANT: if a slide already has an `image` path or `layout: cover`, preserve those " +
  "fields verbatim — never create, change, or remove image paths yourself.";

async function emitDeck(messages: Anthropic.MessageParam[]): Promise<Deck> {
  const resp = await getClient().messages.create(
    {
      model: MODEL,
      max_tokens: MAX_TOKENS,
      system: SYSTEM,
      tools: [DECK_TOOL],
      tool_choice: { type: "tool", name: "emit_deck" },
      messages,
    },
    { timeout: REQUEST_TIMEOUT },
  );

  for (const block of resp.content) {
    if (block.type === "tool_use" && block.name === "emit_deck") {
      const deck = block.input as Deck;
      if (!deck.slides || deck.slides.length === 0) {
        throw new Error("Model returned a deck with no slides.");
      }
      return deck;
    }
  }
  throw new Error("Model did not return a deck.");
}

export function generateDeck(data: unknown): Promise<Deck> {
  return emitDeck([
    {
      role: "user",
      content:
        "Build a minimal slide deck from this data:\n\n" +
        JSON.stringify(data, null, 2),
    },
  ]);
}

export function reviseDeck(deck: Deck, instruction: string): Promise<Deck> {
  return emitDeck([
    {
      role: "user",
      content:
        "Here is the current deck spec:\n\n" +
        JSON.stringify(deck, null, 2) +
        "\n\nApply this revision and return the COMPLETE updated deck " +
        "(not a diff):\n\n" +
        instruction,
    },
  ]);
}
