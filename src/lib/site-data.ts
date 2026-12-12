import type { CSSProperties } from "react";

export const projects: { title: string; href?: string; description: string }[] =
  [
    {
      title: "co.codes",
      href: "https://co.codes",
      description: "Git hosting for humans and the agents they ride with.",
    },
    {
      title: "thenix.guide",
      href: "https://thenix.guide",
      description:
        "A guide to Nix and NixOS. (really just a propaganda piece).",
    },
    {
      title: "rocky.systems",
      href: "https://rocky.systems",
      description:
        "A group of friends who get together on Sundays to hack on code.",
    },
    {
      title: "itsasecret.dev",
      href: "https://itsasecret.dev",
      description:
        "A platform for managing secrets and environment variables with your team.",
    },
    {
      title: "???",
      description: "A development platform. More details soon.",
    },
  ];

export const contactLinks = [
  {
    label: "github",
    href: "https://github.com/hackrdotsh",
    meta: "@hackrdotsh",
  },
  { label: "x", href: "https://x.com/hackrdotsh", meta: "@hackrdotsh" },
  {
    label: "linkedin",
    href: "https://linkedin.com/in/mohammadalahdal",
    meta: "mohammadalahdal",
  },
  { label: "email", href: "mailto:hello@hackr.sh", meta: "hello@hackr.sh" },
];

/** Each project's own primary colours, one or two, from its site. Rows for a
    project light up in these; anything not listed uses the site's accent. */
export const projectColors: Partial<
  Record<string, readonly [string] | readonly [string, string]>
> = {
  "co.codes": ["#8758ff"],
  "thenix.guide": ["#4f46e5"],
  "rocky.systems": ["#f5f2ea"],
  "itsasecret.dev": ["#f5581e"],
  "stoa.gg": ["#a3a85c", "#e8d5b3"],
  "peep.codes": ["#ffc72e", "#e37a33"],
  gojo: ["#ff75b7", "#c792ea"],
  "farabi.study": ["#2dd4bf"],
};

/** A project row's colour, as a custom property for its hover styles. */
export function projectStyle(title: string) {
  const color = projectColors[title]?.[0];
  return color ? ({ "--project": color } as CSSProperties) : undefined;
}
