import { describe, expect, it } from "vitest";
import { postBlocks } from "./post-blocks";

describe("postBlocks", () => {
  it("keeps inline marks as runs", () => {
    expect(
      postBlocks("Some **bold**, `code` and [a link](https://hackr.sh)."),
    ).toEqual([
      {
        type: "paragraph",
        runs: [
          { text: "Some " },
          { text: "bold", bold: true },
          { text: ", " },
          { text: "code", code: true },
          { text: " and " },
          { text: "a link", href: "https://hackr.sh" },
          { text: "." },
        ],
      },
    ]);
  });

  it("makes an image on its own line an image block", () => {
    expect(postBlocks("![A phone](/blog/post/phone.jpg)")).toEqual([
      { type: "image", src: "/blog/post/phone.jpg", alt: "A phone" },
    ]);
  });

  it("colours code by highlight.js role", () => {
    const [block] = postBlocks("```ts\nconst a = 1;\n```");
    expect(block).toEqual({
      type: "code",
      runs: [
        { text: "const", role: "keyword" },
        { text: " a = " },
        { text: "1", role: "number" },
        { text: ";" },
      ],
    });
  });

  it("strikes through between <del> tags", () => {
    expect(postBlocks("a <del>b</del> c")).toEqual([
      {
        type: "paragraph",
        runs: [{ text: "a " }, { text: "b", del: true }, { text: " c" }],
      },
    ]);
  });

  it("nests list items and numbers ordered lists from their start", () => {
    expect(postBlocks("3. one\n4. two")).toEqual([
      {
        type: "list",
        ordered: true,
        start: 3,
        items: [
          [{ type: "text", runs: [{ text: "one" }] }],
          [{ type: "text", runs: [{ text: "two" }] }],
        ],
      },
    ]);
  });
});
