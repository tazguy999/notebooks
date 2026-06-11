/**
 * OpenTelemetry wiring for the deck generator (OpenLLMetry / Traceloop JS).
 *
 * Auto-instruments the Anthropic SDK — every call in `llm.ts` is captured with no code
 * changes there — and exports OTLP traces to a collector. Defaults to a local
 * `grafana/otel-lgtm` container on :4318 (OTLP/HTTP); override with OTEL_EXPORTER_OTLP_ENDPOINT,
 * or point it at Azure Monitor's OTLP endpoint on the lift. Mirrors the Python pptgen/telemetry.py.
 *
 * `initTelemetry()` is idempotent (installs the provider once per process). Because we pass the
 * already-imported `@anthropic-ai/sdk` module via `instrumentModules`, ordering vs. llm.ts's
 * import doesn't matter — initialise any time before the first API call.
 *
 * NOTE: traceContent (prompt/completion text capture) is ON by default — gate for PII before prod.
 */
import * as anthropic from "@anthropic-ai/sdk";
import * as traceloop from "@traceloop/node-server-sdk";

let initialised = false;

export interface TelemetryOpts {
  serviceName?: string;
  /** OTLP/HTTP base URL; default OTEL_EXPORTER_OTLP_ENDPOINT or http://localhost:4318. */
  baseUrl?: string;
}

/** Set up the tracer provider + Anthropic auto-instrumentation. No-op if already initialised. */
export function initTelemetry(opts: TelemetryOpts = {}): void {
  if (initialised) return;
  const baseUrl =
    opts.baseUrl ?? process.env.OTEL_EXPORTER_OTLP_ENDPOINT ?? "http://localhost:4318";

  traceloop.initialize({
    appName: opts.serviceName ?? "ppt-prototype-ts",
    baseUrl,
    disableBatch: true, // flush spans immediately (local dev / short-lived scripts)
    traceloopSyncEnabled: false, // no Traceloop cloud / prompt-registry sync
    instrumentModules: { anthropic }, // patch the already-imported Anthropic SDK
  });

  initialised = true;
}
