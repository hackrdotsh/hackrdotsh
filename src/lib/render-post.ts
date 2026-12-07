import hljs from "highlight.js/lib/core";
import bash from "highlight.js/lib/languages/bash";
import css from "highlight.js/lib/languages/css";
import diff from "highlight.js/lib/languages/diff";
import go from "highlight.js/lib/languages/go";
import ini from "highlight.js/lib/languages/ini";
import javascript from "highlight.js/lib/languages/javascript";
import json from "highlight.js/lib/languages/json";
import lua from "highlight.js/lib/languages/lua";
import nix from "highlight.js/lib/languages/nix";
import python from "highlight.js/lib/languages/python";
import rust from "highlight.js/lib/languages/rust";
import typescript from "highlight.js/lib/languages/typescript";
import xml from "highlight.js/lib/languages/xml";
import yaml from "highlight.js/lib/languages/yaml";
import { Marked } from "marked";
import { markedHighlight } from "marked-highlight";

// Registering a language also registers its aliases, such as sh, ts and toml.
const languages = {
  bash,
  css,
  diff,
  go,
  ini,
  javascript,
  json,
  lua,
  nix,
  python,
  rust,
  typescript,
  xml,
  yaml,
};

for (const [name, language] of Object.entries(languages)) {
  hljs.registerLanguage(name, language);
}

const markdown = new Marked(
  markedHighlight({
    emptyLangClass: "hljs",
    langPrefix: "hljs language-",
    highlight(code, lang) {
      // marked escapes the block itself when the code comes back unchanged.
      if (!hljs.getLanguage(lang)) {
        return code;
      }
      return hljs.highlight(code, { language: lang }).value;
    },
  }),
);

/** Renders a post's Markdown to HTML, colouring fenced code blocks that name
    a known language. Other blocks stay plain. */
export function renderPost(content: string): Promise<string> {
  return Promise.resolve(markdown.parse(content));
}
