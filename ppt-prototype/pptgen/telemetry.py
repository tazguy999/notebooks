"""OpenTelemetry wiring for the deck generator.

Auto-instruments the Anthropic SDK (every call in `llm.py` is captured with no code
changes there) and exports OTLP traces to a collector. Defaults to a local
`grafana/otel-lgtm` container on :4317; override with the standard OTEL_* env vars, or
point OTEL_EXPORTER_OTLP_ENDPOINT at Azure Monitor's OTLP endpoint on the lift.

`init_telemetry()` is idempotent — safe under Jupyter's %autoreload and repeated
cell re-runs (it installs the provider once per process).
"""
import os

_initialised = False


def init_telemetry(service_name: str = "ppt-prototype-notebook"):
    """Set up the tracer provider + Anthropic auto-instrumentation. Returns the
    provider (or None if already initialised this process)."""
    global _initialised
    if _initialised:
        return None

    from opentelemetry import trace
    from opentelemetry.sdk.resources import Resource
    from opentelemetry.sdk.trace import TracerProvider
    from opentelemetry.sdk.trace.export import BatchSpanProcessor
    from opentelemetry.exporter.otlp.proto.grpc.trace_exporter import OTLPSpanExporter
    from opentelemetry.instrumentation.anthropic import AnthropicInstrumentor

    endpoint = os.environ.get("OTEL_EXPORTER_OTLP_ENDPOINT", "http://localhost:4317")

    provider = TracerProvider(resource=Resource.create({"service.name": service_name}))
    provider.add_span_processor(BatchSpanProcessor(OTLPSpanExporter(endpoint=endpoint)))
    trace.set_tracer_provider(provider)

    # Captures model, prompts/completions, token usage, latency for every Anthropic call.
    AnthropicInstrumentor().instrument()

    _initialised = True
    return provider
