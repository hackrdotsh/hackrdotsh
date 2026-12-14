import { Lexer, type Token, type Tokens } from "marked";
import { hljs } from "./highlight";

/** A stretch of text with its marks. In a code block, `role` is what
    highlight.js made of it, grouped as the blog's prose colours it. */
export interface PostRun {
  text: string;
  bold?: true;
  italic?: true;
  del?: true;
  code?: true;
  href?: string;
  role?: string;
}

/** A post's Markdown as blocks the iOS app draws natively. */
export type PostBlock =
  | { type: "heading"; depth: number; runs: PostRun[] }
  | { type: "paragraph"; runs: PostRun[] }
  /** A tight list item's text: no paragraph margins around it. */
  | { type: "text"; runs: PostRun[] }
  | { type: "code"; runs: PostRun[] }
  | { type: "image"; src: string; alt: string }
  | { type: "list"; ordered: boolean; start: number; items: PostBlock[][] }
  | { type: "quote"; blocks: PostBlock[] }
  | { type: "table"; header: PostRun[][]; rows: PostRun[][][] }
  | { type: "rule" };

type Marks = Omit<PostRun, "text" | "role">;

const roles: Record<string, string[]> = {
  comment: ["comment", "quote", "meta"],
  keyword: ["keyword", "built_in", "selector-tag", "section", "name"],
  string: ["string", "regexp", "addition"],
  number: ["number", "literal", "symbol", "deletion"],
  variable: [
    "variable",
    "template-variable",
    "attr",
    "attribute",
    "property",
    "params",
  ],
  title: ["title", "type"],
  punctuation: ["punctuation", "operator"],
};

function roleOf(classes: string): string | undefined {
  for (const name of classes.split(/\s+/)) {
    const bare = name.replace(/^hljs-/, "").split(".")[0];
    for (const [role, names] of Object.entries(roles)) {
      if (names.includes(bare)) return role;
    }
  }
  return undefined;
}

function decodeEntities(html: string): string {
  return html
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&#x27;", "'")
    .replaceAll("&#39;", "'")
    .replaceAll("&amp;", "&");
}

/** highlight.js HTML as runs of text, each with the role of its innermost
    coloured span. */
function codeRuns(code: string, lang: string | undefined): PostRun[] {
  if (!lang || !hljs.getLanguage(lang)) return [{ text: code }];
  const html = hljs.highlight(code, { language: lang }).value;
  const runs: PostRun[] = [];
  const stack: (string | undefined)[] = [];
  for (const part of html.split(/(<span class="[^"]*">|<\/span>)/)) {
    if (part.startsWith("<span")) {
      stack.push(roleOf(part.slice(13, -2)) ?? stack.at(-1));
    } else if (part === "</span>") {
      stack.pop();
    } else if (part) {
      const text = decodeEntities(part);
      const role = stack.at(-1);
      const last = runs.at(-1);
      if (last && last.role === role) {
        last.text += text;
      } else {
        runs.push(role ? { text, role } : { text });
      }
    }
  }
  return runs;
}

/** Inline tokens as runs of text with their marks. */
function inline(tokens: Token[] | undefined, outer: Marks = {}): PostRun[] {
  const runs: PostRun[] = [];
  let marks = outer;
  const push = (text: string, extra: Marks = {}) => {
    if (text) runs.push({ text, ...marks, ...extra });
  };
  for (const token of tokens ?? []) {
    switch (token.type) {
      case "text":
        if (token.tokens) runs.push(...inline(token.tokens, marks));
        else push(decodeEntities(token.text));
        break;
      case "escape":
        push(token.text);
        break;
      case "strong":
        runs.push(...inline(token.tokens, { ...marks, bold: true }));
        break;
      case "em":
        runs.push(...inline(token.tokens, { ...marks, italic: true }));
        break;
      case "del":
        runs.push(...inline(token.tokens, { ...marks, del: true }));
        break;
      case "codespan":
        push(decodeEntities(token.text), { code: true });
        break;
      case "link":
        runs.push(...inline(token.tokens, { ...marks, href: token.href }));
        break;
      case "br":
        push("\n");
        break;
      case "html": {
        // <del> strikes through what follows until </del>; <time> only wraps text.
        if (/^<del>$/i.test(token.text)) {
          marks = { ...marks, del: true };
        } else if (/^<\/del>$/i.test(token.text)) {
          const { del: _, ...rest } = marks;
          marks = rest;
        }
        break;
      }
      default:
        push(token.raw);
    }
  }
  return runs;
}

/** A paragraph that is only an image, as `![alt](src)` on its own line. */
function loneImage(token: Tokens.Paragraph): Tokens.Image | undefined {
  const [only, ...rest] = token.tokens;
  if (only?.type === "image" && rest.length === 0) return only as Tokens.Image;
  return undefined;
}

function blocks(tokens: Token[]): PostBlock[] {
  const out: PostBlock[] = [];
  for (const token of tokens) {
    switch (token.type) {
      case "heading":
        out.push({
          type: "heading",
          depth: token.depth,
          runs: inline(token.tokens),
        });
        break;
      case "paragraph": {
        const image = loneImage(token as Tokens.Paragraph);
        if (image) {
          out.push({ type: "image", src: image.href, alt: image.text });
        } else {
          out.push({ type: "paragraph", runs: inline(token.tokens) });
        }
        break;
      }
      case "text":
        out.push({ type: "text", runs: inline(token.tokens ?? [token]) });
        break;
      case "code":
        out.push({ type: "code", runs: codeRuns(token.text, token.lang) });
        break;
      case "list": {
        const list = token as Tokens.List;
        out.push({
          type: "list",
          ordered: list.ordered,
          start: typeof list.start === "number" ? list.start : 1,
          items: list.items.map((item) => blocks(item.tokens)),
        });
        break;
      }
      case "blockquote":
        out.push({ type: "quote", blocks: blocks(token.tokens ?? []) });
        break;
      case "table": {
        const table = token as Tokens.Table;
        out.push({
          type: "table",
          header: table.header.map((cell) => inline(cell.tokens)),
          rows: table.rows.map((row) => row.map((cell) => inline(cell.tokens))),
        });
        break;
      }
      case "hr":
        out.push({ type: "rule" });
        break;
      default:
        // Spaces and raw HTML draw nothing.
        break;
    }
  }
  return out;
}

/** Parses a post's Markdown as `marked` reads it for the site. */
export function postBlocks(markdown: string): PostBlock[] {
  return blocks(new Lexer().lex(markdown));
}
