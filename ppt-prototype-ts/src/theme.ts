/** Theme = all visual styling in one place. brand.fetchBrand() produces these from a website. */

export interface Theme {
  background: string;
  title: string;    // title/section headings + column titles
  body: string;     // bullet + body text
  subtitle: string; // subtitle / muted
  accent: string;
  font: string;
  _source?: string; // url the theme was inferred from, if any
}

export const DEFAULT_THEME: Theme = {
  background: "#FFFFFF",
  title: "#1F6FEB",
  body: "#202020",
  subtitle: "#606060",
  accent: "#1F6FEB",
  font: "Calibri",
};

/** A fresh copy of the default theme (never mutate the module-level object). */
export function defaultTheme(): Theme {
  return { ...DEFAULT_THEME };
}
