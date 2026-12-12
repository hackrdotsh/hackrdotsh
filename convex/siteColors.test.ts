import { describe, expect, it } from "vitest";
import { parseColor, pickColors } from "./siteColors";

describe("pickColors", () => {
  it("prefers a brand property over a more frequent status colour", () => {
    const css = `
      :root { --brand-violet: #8758ff; --logo: var(--brand-violet); --danger: #e5484d; }
      .a { color: #e5484d } .b { color: #e5484d } .c { color: #e5484d }
      .d { color: var(--danger) } .e { border-color: #e5484d }
    `;
    expect(pickColors("", [css])).toEqual(["#8758ff"]);
  });

  it("follows var() chains into lab() values", () => {
    const css = `
      :root { --accent: lab(67.6928% -68.0661 12.1913); --primary: var(--accent); }
    `;
    expect(pickColors("", [css])).toEqual(["#00c28c"]);
  });

  it("finds nothing on a monochrome site", () => {
    const css = `:root { --background: #0a0a0a; --foreground: #fafafa; --border: #ffffff1a; }`;
    expect(pickColors("", [css])).toEqual([]);
  });

  it("adds a second brand colour of a different hue", () => {
    const css = `:root { --primary: #ffc72e; --accent: #e37a33; }`;
    expect(pickColors("", [css])).toEqual(["#ffc72e", "#e37a33"]);
  });

  it("drops colours too dark for the site's background", () => {
    const css = `:root { --primary: #1e1b4b; }`;
    expect(pickColors("", [css])).toEqual([]);
  });

  it("uses the page's theme-color", () => {
    const html = `<meta name="theme-color" content="#f5581e">`;
    expect(pickColors(html, [])).toEqual(["#f5581e"]);
  });
});

describe("parseColor", () => {
  it("ignores mostly transparent colours", () => {
    expect(parseColor("#f5581e1f")).toBeNull();
    expect(parseColor("rgb(255 0 0 / 0.2)")).toBeNull();
  });

  it("reads oklch()", () => {
    expect(parseColor("oklch(0.7 0.19 170)")?.[0]).toBeCloseTo(0.7);
  });
});
