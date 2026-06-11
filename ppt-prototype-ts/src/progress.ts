/** Tiny elapsed-seconds spinner for interactive (CLI) use. No-op when not verbose. */

export interface Spin {
  stop(): void;
}

const NULL_SPIN: Spin = { stop() {} };

export function spinner(label: string, verbose = true): Spin {
  if (!verbose) return NULL_SPIN;
  const start = Date.now();
  let i = 0;
  process.stderr.write(`\r  ⏳ ${label}… 0s`);
  const t = setInterval(() => {
    i += 1;
    process.stderr.write(`\r  ⏳ ${label}… ${i}s`);
  }, 1000);
  return {
    stop() {
      clearInterval(t);
      const s = ((Date.now() - start) / 1000).toFixed(1);
      process.stderr.write(`\r  ✅ ${label} — ${s}s${" ".repeat(12)}\n`);
    },
  };
}
