/**
 * Classify a free-text chat message into an action.
 *
 *   { kind: "theme",   arg: url }   restyle from a website
 *   { kind: "cover",   arg: url }   add a cover slide from a site's main image
 *   { kind: "undo",    arg: null }  revert
 *   { kind: "quit",    arg: null }  end session
 *   { kind: "content", arg: msg }   LLM content revision (the default)
 */
export type RouteKind = "theme" | "cover" | "undo" | "quit" | "content";

export interface Route {
  kind: RouteKind;
  arg: string | null;
}

const URL_RE = /https?:\/\/[^\s]+/;
const STYLE_RE = /\b(theme|brand|colou?rs?|palette|fonts?|styl\w*|match)\b|looks? like/i;
const COVER_RE = /\b(cover|hero)\b|main image|image from|logo|p(?:hoto|icture) from/i;

function firstUrl(msg: string): string | null {
  const m = URL_RE.exec(msg);
  return m ? m[0].replace(/[.,)]+$/, "") : null;
}

export function classify(msg: string): Route {
  const trimmed = msg.trim();
  const cmd = trimmed.toLowerCase();
  if (cmd === "q" || cmd === "quit" || cmd === "exit") return { kind: "quit", arg: null };
  if (cmd === "undo") return { kind: "undo", arg: null };
  if (cmd.startsWith("theme ")) return { kind: "theme", arg: trimmed.slice(6).trim() };
  if (cmd.startsWith("cover ")) return { kind: "cover", arg: trimmed.slice(6).trim() };

  const url = firstUrl(msg);
  if (url) {
    if (COVER_RE.test(msg)) return { kind: "cover", arg: url };
    if (STYLE_RE.test(msg) || trimmed === url) return { kind: "theme", arg: url };
  }
  return { kind: "content", arg: msg };
}
