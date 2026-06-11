/**
 * DeckSession — stateful orchestration over the pure modules.
 *
 * Holds deck + history + theme and exposes the operations the demo (and, later, an Azure
 * Functions handler) drive. `verbose` shows spinners/outlines for interactive use; set it
 * false on a server. For Azure, the in-memory deck/history/theme here are exactly what would
 * move to Redis/Cosmos, and outputDir is what would become Blob Storage.
 */
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import * as brand from "./brand";
import * as llm from "./llm";
import { spinner, type Spin } from "./progress";
import { renderPptx } from "./render";
import { defaultTheme, type Theme } from "./theme";
import type { Deck, Slide } from "./types";

export interface SessionOpts {
  data?: unknown;
  theme?: Theme;
  outputDir?: string;
  verbose?: boolean;
}

export class DeckSession {
  data: unknown;
  theme: Theme;
  outputDir: string;
  deck: Deck | null = null;
  history: Deck[] = [];
  verbose: boolean;

  constructor(opts: SessionOpts = {}) {
    this.data = opts.data ?? null;
    this.theme = opts.theme ?? defaultTheme();
    this.outputDir = opts.outputDir ?? "output";
    mkdirSync(this.outputDir, { recursive: true });
    this.verbose = opts.verbose ?? true;
  }

  // -- internal helpers ---------------------------------------------------
  private spin(label: string): Spin {
    return spinner(label, this.verbose);
  }

  private outline(): void {
    if (!this.verbose || !this.deck) return;
    console.log(`  ${this.deck.slides.length} slides:`);
    this.deck.slides.forEach((s, i) => {
      console.log(`    ${String(i).padStart(2)} [${(s.layout ?? "bullets").padEnd(10)}] ${s.title ?? ""}`);
    });
  }

  private async commit(deck: Deck, name = "deck.pptx"): Promise<string> {
    this.deck = deck;
    this.history.push(deck);
    return this.save(name);
  }

  // -- operations ---------------------------------------------------------
  async generate(): Promise<string> {
    const sp = this.spin("generating deck");
    try {
      const deck = await llm.generateDeck(this.data);
      this.deck = deck;
      this.history = [deck];
    } finally {
      sp.stop();
    }
    const p = await this.save();
    this.outline();
    return p;
  }

  async revise(instruction: string): Promise<string> {
    if (!this.deck) throw new Error("no deck yet; call generate() first");
    const sp = this.spin("applying revision");
    let deck: Deck;
    try {
      deck = await llm.reviseDeck(this.deck, instruction);
    } finally {
      sp.stop();
    }
    const p = await this.commit(deck);
    this.outline();
    return p;
  }

  async setThemeFrom(url: string): Promise<string> {
    const sp = this.spin(`reading brand from ${url}`);
    try {
      this.theme = await brand.fetchBrand(url);
    } finally {
      sp.stop();
    }
    if (this.verbose) {
      const { _source, ...rest } = this.theme;
      void _source;
      console.log("  theme:", rest);
    }
    return this.save();
  }

  async addCover(
    opts: { url?: string; image?: string; title?: string; subtitle?: string } = {},
  ): Promise<string> {
    if (!this.deck) throw new Error("no deck yet; call generate() first");
    const sp = this.spin(opts.url ? "fetching main image" : "adding cover");
    let img: string | undefined;
    try {
      img =
        opts.image ??
        (opts.url ? await brand.fetchHeroImage(opts.url, join(this.outputDir, "assets")) : undefined);
    } finally {
      sp.stop();
    }
    const baseTitle = opts.title ?? this.deck.slides[0]?.title ?? "Cover";
    const cover: Slide = { layout: "cover", title: baseTitle, image: img };
    if (opts.subtitle) cover.subtitle = opts.subtitle;
    const deck: Deck = { ...this.deck, slides: [cover, ...this.deck.slides] };
    const p = await this.commit(deck);
    this.outline();
    return p;
  }

  async undo(): Promise<string | null> {
    if (this.history.length > 1) {
      this.history.pop();
      this.deck = this.history[this.history.length - 1];
      return this.save();
    }
    if (this.verbose) console.log("  nothing to undo.");
    return null;
  }

  async save(name = "deck.pptx"): Promise<string> {
    if (!this.deck) throw new Error("no deck to save");
    return renderPptx(this.deck, join(this.outputDir, name), this.theme);
  }

  async preview(saveTo?: string): Promise<Buffer> {
    if (!this.deck) throw new Error("no deck to preview");
    const { preview } = await import("./preview"); // lazy: only loads Chromium path when used
    return preview(this.deck, this.theme, saveTo);
  }
}
