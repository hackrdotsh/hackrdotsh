/**
 * Senses a website's primary colours from its HTML and stylesheets, so rows
 * that link to it can light up in them.
 *
 * Every colour the page declares is a candidate, scoring for each time it is
 * written or referenced through a custom property. Colours held by a
 * property named like a brand colour (primary, accent, brand), or set as the
 * page's theme-color, outrank all others; status colours (danger, success,
 * ...) never count as the brand. Greys, and colours too dark to read on this
 * site's near-black, are dropped. Near-identical colours merge. The best
 * colour wins, and a second joins it when it is a clearly different hue and
 * nearly as prominent.
 */

const MAX_BYTES = 1_500_000;
const MAX_STYLESHEETS = 6;
const TIMEOUT_MS = 8000;

const BRAND_NAME = /(?:^|-)(primary|accent|brand|main|theme)(?:-|$)/;
const NOT_BRAND = /foreground|text|muted|subtle|glow|border|ring/;
const STATUS_NAME =
  /danger|destructive|error|success|warning|info|red|green|yellow|amber/;

/** Below this OKLCH chroma a colour reads as grey. */
const MIN_CHROMA = 0.06;
/** Below this OKLab lightness a colour disappears on the dark background. */
const MIN_LIGHTNESS = 0.5;
/** Colours closer than this in OKLab count as one. */
const MERGE_DISTANCE = 0.07;
/** A second colour must differ in hue by this much, in degrees... */
const SECOND_HUE_GAP = 30;
/** ...and score at least this share of the first. */
const SECOND_SHARE = 0.3;

type Lab = [number, number, number];

interface Candidate {
  lab: Lab;
  score: number;
  brand: boolean;
}

// ---------- colour maths ----------

const toLinear = (c: number) =>
  c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
const fromLinear = (c: number) =>
  c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055;

function rgbToLab(r: number, g: number, b: number): Lab {
  const [lr, lg, lb] = [r, g, b].map((c) => toLinear(c / 255));
  const l = Math.cbrt(
    0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb,
  );
  const m = Math.cbrt(
    0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb,
  );
  const s = Math.cbrt(
    0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb,
  );
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function labToHex([L, a, b]: Lab): string {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const rgb = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
  return `#${rgb
    .map((c) => {
      const byte = Math.round(Math.min(1, Math.max(0, fromLinear(c))) * 255);
      return byte.toString(16).padStart(2, "0");
    })
    .join("")}`;
}

/** CIE Lab (D50), as CSS lab() writes it, to OKLab. */
function cieLabToLab(L: number, a: number, b: number): Lab {
  const fy = (L + 16) / 116;
  const fx = fy + a / 500;
  const fz = fy - b / 200;
  const inverse = (t: number) =>
    t ** 3 > 216 / 24389 ? t ** 3 : (116 * t - 16) / (24389 / 27);
  // XYZ under D50.
  const x = inverse(fx) * 0.96422;
  const y = L > 8 ? fy ** 3 : L / (24389 / 27);
  const z = inverse(fz) * 0.82521;
  // Bradford-adapted straight to linear sRGB (D65).
  const linear = [
    3.1341359569958707 * x - 1.6173863321612538 * y - 0.4906619460083532 * z,
    -0.978795502912089 * x + 1.916254567259524 * y + 0.03344273116131949 * z,
    0.07195537988411677 * x - 0.2289768264158322 * y + 1.405386058324125 * z,
  ];
  const [r, g, bl] = linear.map(
    (c) => Math.min(1, Math.max(0, fromLinear(c))) * 255,
  );
  return rgbToLab(r, g, bl);
}

const chroma = ([, a, b]: Lab) => Math.hypot(a, b);
const hue = ([, a, b]: Lab) => ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360;
const distance = (x: Lab, y: Lab) =>
  Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);

function hueGap(x: Lab, y: Lab) {
  const gap = Math.abs(hue(x) - hue(y));
  return Math.min(gap, 360 - gap);
}

/** A number, or a percentage of `full`. */
function amount(token: string, full: number) {
  return token.endsWith("%")
    ? (Number.parseFloat(token) / 100) * full
    : Number.parseFloat(token);
}

/** One CSS colour as OKLab, or null for anything unparsed or transparent. */
export function parseColor(raw: string): Lab | null {
  const text = raw.trim().toLowerCase();

  const hex = text.match(/^#([0-9a-f]{3,8})$/);
  if (hex) {
    let digits = hex[1];
    if (digits.length === 3 || digits.length === 4) {
      digits = [...digits].map((d) => d + d).join("");
    }
    if (digits.length !== 6 && digits.length !== 8) return null;
    if (digits.length === 8 && Number.parseInt(digits.slice(6), 16) < 128) {
      return null;
    }
    const [r, g, b] = [0, 2, 4].map((i) =>
      Number.parseInt(digits.slice(i, i + 2), 16),
    );
    return rgbToLab(r, g, b);
  }

  const fn = text.match(/^(rgba?|oklch|oklab|lab|hsla?)\(([^)]*)\)$/);
  if (!fn) return null;
  const parts = fn[2].split(/[\s,/]+/).filter(Boolean);
  if (parts.length < 3 || parts.some((p) => p.startsWith("var("))) {
    return null;
  }
  if (parts[3] !== undefined && amount(parts[3], 1) < 0.5) return null;

  if (fn[1].startsWith("rgb")) {
    const [r, g, b] = parts.slice(0, 3).map((p) => amount(p, 255));
    return rgbToLab(r, g, b);
  }
  if (fn[1] === "lab") {
    return cieLabToLab(
      amount(parts[0], 100),
      amount(parts[1], 125),
      amount(parts[2], 125),
    );
  }
  if (fn[1] === "oklab") {
    return [amount(parts[0], 1), amount(parts[1], 0.4), amount(parts[2], 0.4)];
  }
  if (fn[1] === "oklch") {
    const L = amount(parts[0], 1);
    const C = amount(parts[1], 0.4);
    const h = (Number.parseFloat(parts[2]) * Math.PI) / 180;
    return [L, C * Math.cos(h), C * Math.sin(h)];
  }
  // hsl
  const h = Number.parseFloat(parts[0]);
  const s = amount(parts[1], 1);
  const l = amount(parts[2], 1);
  const k = (n: number) => (n + h / 30) % 12;
  const f = (n: number) =>
    l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return rgbToLab(f(0) * 255, f(8) * 255, f(4) * 255);
}

// ---------- picking ----------

const COLOR_TOKEN =
  /#[0-9a-f]{3,8}\b|(?:rgba?|oklch|oklab|lab|hsla?)\([^()]*\)/gi;

/** The one or two primary colours of a page, as hex, from its HTML and the
    text of its stylesheets. Empty when nothing colourful stands out. */
export function pickColors(html: string, stylesheets: string[]): string[] {
  const sources = [html, ...stylesheets];
  const scores = new Map<string, Candidate>();
  const add = (raw: string, weight: number, brand = false) => {
    const lab = parseColor(raw);
    if (!lab || lab.some(Number.isNaN)) return;
    const key = labToHex(lab);
    const known = scores.get(key);
    if (known) {
      known.score += weight;
      known.brand ||= brand;
    } else {
      scores.set(key, { lab, score: weight, brand });
    }
  };

  // Custom properties: every value each is given (light and dark themes
  // set the same one twice), and how often each is used.
  const properties = new Map<string, string[]>();
  const uses = new Map<string, number>();
  for (const text of sources) {
    for (const [, name, value] of text.matchAll(/--([\w-]+)\s*:\s*([^;}]+)/g)) {
      const key = name.toLowerCase();
      properties.set(key, [...(properties.get(key) ?? []), value.trim()]);
    }
    for (const [, name] of text.matchAll(/var\(\s*--([\w-]+)/g)) {
      const key = name.toLowerCase();
      uses.set(key, (uses.get(key) ?? 0) + 1);
    }
  }
  /** A property's colours, following var() references a few hops. */
  const resolve = (name: string, hops = 4): string[] =>
    (properties.get(name) ?? []).flatMap((value) => {
      const reference = value.match(/^var\(\s*--([\w-]+)\s*\)$/);
      if (!reference) return [value];
      return hops > 0 ? resolve(reference[1].toLowerCase(), hops - 1) : [];
    });
  for (const [name] of properties) {
    if (STATUS_NAME.test(name)) continue;
    const brand = BRAND_NAME.test(name) && !NOT_BRAND.test(name);
    for (const value of resolve(name)) {
      add(value, (uses.get(name) ?? 0) + (brand ? 1 : 0), brand);
    }
  }

  // Colours written directly.
  for (const text of sources) {
    for (const [token] of text.matchAll(COLOR_TOKEN)) add(token, 1);
  }

  const theme = html.match(
    /<meta[^>]+name=["']theme-color["'][^>]*content=["']([^"']+)["']/i,
  );
  if (theme) add(theme[1], 1, true);

  // Brand colours first, then by score, then the more vivid.
  const rank = (x: Candidate, y: Candidate) =>
    Number(y.brand) - Number(x.brand) ||
    y.score - x.score ||
    chroma(y.lab) - chroma(x.lab);

  // Keep colourful, readable candidates, merging near-duplicates into the
  // higher ranked of the two.
  const candidates: Candidate[] = [];
  const ranked = [...scores.values()]
    .filter(({ lab }) => chroma(lab) >= MIN_CHROMA && lab[0] >= MIN_LIGHTNESS)
    .sort(rank);
  for (const candidate of ranked) {
    const near = candidates.find(
      (kept) => distance(kept.lab, candidate.lab) < MERGE_DISTANCE,
    );
    if (near) {
      near.score += candidate.score;
      near.brand ||= candidate.brand;
    } else {
      candidates.push({ ...candidate });
    }
  }
  candidates.sort(rank);

  const [first] = candidates;
  if (!first) return [];
  const second = candidates.find(
    (candidate) =>
      candidate !== first &&
      candidate.brand === first.brand &&
      candidate.score >= first.score * SECOND_SHARE &&
      hueGap(candidate.lab, first.lab) >= SECOND_HUE_GAP,
  );
  return [first, second]
    .filter((c): c is Candidate => c !== undefined)
    .map((c) => labToHex(c.lab));
}

// ---------- fetching ----------

/** A response body as text, cut off at MAX_BYTES. */
async function readText(response: Response) {
  const reader = response.body?.getReader();
  if (!reader) return "";
  const decoder = new TextDecoder();
  let text = "";
  let bytes = 0;
  while (bytes < MAX_BYTES) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    text += decoder.decode(value, { stream: true });
  }
  await reader.cancel().catch(() => {});
  return text;
}

async function get(url: string) {
  const response = await fetch(url, {
    headers: { "user-agent": "hackr.sh colour sensing" },
    redirect: "follow",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return { text: await readText(response), url: response.url || url };
}

/** Fetches a page and its first few stylesheets and picks its colours.
    Unreachable stylesheets are skipped; an unreachable page throws. */
export async function senseSiteColors(url: string): Promise<string[]> {
  // Older vouches were saved without a scheme.
  const page = await get(/^https?:\/\//i.test(url) ? url : `https://${url}`);
  const links = [...page.text.matchAll(/<link[^>]+>/gi)]
    .map(([tag]) => tag)
    .filter((tag) => /rel=["']?stylesheet/i.test(tag))
    .map((tag) => tag.match(/href=["']([^"']+)["']/i)?.[1])
    .filter((href): href is string => Boolean(href))
    .slice(0, MAX_STYLESHEETS);

  const stylesheets = await Promise.allSettled(
    links.map(async (href) => (await get(new URL(href, page.url).href)).text),
  );
  return pickColors(
    page.text,
    stylesheets.flatMap((result) =>
      result.status === "fulfilled" ? [result.value] : [],
    ),
  );
}
