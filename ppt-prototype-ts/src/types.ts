/** Deck spec shape — the single contract between llm.ts (emits) and render.ts (consumes). */

export type Layout = "title" | "section" | "bullets" | "two_column" | "cover";

export type Bullet = string | { text: string; level?: number };

export interface Slide {
  layout: Layout;
  title: string;
  subtitle?: string;
  bullets?: Bullet[];
  left_title?: string;
  left?: Bullet[];
  right_title?: string;
  right?: Bullet[];
  image?: string; // local image file path, set by tools — never invented by the model
}

export interface Deck {
  title: string;
  slides: Slide[];
}
