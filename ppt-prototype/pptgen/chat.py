"""Interactive revision loop for notebook/CLI use (input()-driven).

A server (FastAPI) would not use this — it would call DeckSession methods per request and
map the same routing.classify() over an HTTP body. This is the interactive shell only.
"""
from . import routing

MAX_REVISIONS = 25


def run_chat(session, max_revisions=MAX_REVISIONS):
    print("Revision chat. Commands: <instruction> | 'theme <url>' | 'cover <url>' | 'undo' | 'q'.")
    t = session.theme
    print(f"Current theme: bg {t['background']} · accent {t['accent']} · font {t['font']}"
          + (f" (from {t['_source']})" if t.get('_source') else " (default)"))
    n = 0
    while n < max_revisions:
        try:
            msg = input(f"[{n}/{max_revisions}] revise> ").strip()
        except (KeyboardInterrupt, EOFError):
            print("\nStopped."); return
        if not msg:
            continue

        kind, arg = routing.classify(msg)
        if kind == "quit":
            print("Done."); return
        try:
            if kind == "undo":
                session.undo()
            elif kind == "theme":
                session.set_theme_from(arg)
            elif kind == "cover":
                session.add_cover(url=arg)
            else:                       # content -> LLM revision (the only metered path)
                session.revise(arg)
                n += 1
        except KeyboardInterrupt:
            print("\n  cancelled; deck unchanged.")
        except Exception as e:
            print(f"  ⚠️  {kind} failed ({type(e).__name__}: {e}); deck unchanged.")
    print(f"Reached the {max_revisions}-revision cap. Call run_chat(session) again to continue.")
