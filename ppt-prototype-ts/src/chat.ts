/**
 * Interactive revision loop for CLI use (readline-driven).
 *
 * An Azure Functions handler would NOT use this — it would call DeckSession methods per
 * request and map the same routing.classify() over an HTTP body. This is the interactive
 * shell only.
 */
import * as readline from "node:readline";
import { classify } from "./routing";
import type { DeckSession } from "./session";

const MAX_REVISIONS = 25;

export async function runChat(session: DeckSession, maxRevisions = MAX_REVISIONS): Promise<void> {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const ask = (q: string): Promise<string> => new Promise((res) => rl.question(q, res));

  console.log("Revision chat. Commands: <instruction> | 'theme <url>' | 'cover <url>' | 'undo' | 'q'.");
  const t = session.theme;
  console.log(
    `Current theme: bg ${t.background} · accent ${t.accent} · font ${t.font}` +
      (t._source ? ` (from ${t._source})` : " (default)"),
  );

  let n = 0;
  try {
    while (n < maxRevisions) {
      const msg = (await ask(`[${n}/${maxRevisions}] revise> `)).trim();
      if (!msg) continue;

      const { kind, arg } = classify(msg);
      if (kind === "quit") {
        console.log("Done.");
        return;
      }
      try {
        if (kind === "undo") await session.undo();
        else if (kind === "theme") await session.setThemeFrom(arg!);
        else if (kind === "cover") await session.addCover({ url: arg! });
        else {
          await session.revise(arg!); // content -> LLM revision (the only metered path)
          n += 1;
        }
      } catch (e) {
        const name = e instanceof Error ? e.constructor.name : "Error";
        const m = e instanceof Error ? e.message : String(e);
        console.log(`  ⚠️  ${kind} failed (${name}: ${m}); deck unchanged.`);
      }
    }
    console.log(`Reached the ${maxRevisions}-revision cap. Call runChat(session) again to continue.`);
  } finally {
    rl.close();
  }
}
