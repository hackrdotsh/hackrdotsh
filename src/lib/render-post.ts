import { Marked } from "marked";
import { markedHighlight } from "marked-highlight";
import { hljs } from "~/lib/highlight";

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
