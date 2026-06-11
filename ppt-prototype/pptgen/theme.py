"""Theme = all visual styling in one place. fetch_brand() produces these from a website."""

DEFAULT_THEME = {
    "background": "#FFFFFF",
    "title":      "#1F6FEB",   # title/section headings + column titles
    "body":       "#202020",   # bullet + body text
    "subtitle":   "#606060",   # subtitle / muted
    "accent":     "#1F6FEB",
    "font":       "Calibri",
}


def default_theme():
    """A fresh copy of the default theme (never mutate the module-level dict)."""
    return dict(DEFAULT_THEME)
