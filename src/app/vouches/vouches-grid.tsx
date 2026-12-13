"use client";

import { DitherHover } from "@hackr/design/dither-hover";
import { useQuery } from "convex/react";
import { ArrowUpRight } from "lucide-react";
import { rowColorStyle } from "~/lib/row-color";
import { api } from "../../../convex/_generated/api";

function safeHostname(url: string): string | null {
  try {
    return new URL(url).hostname;
  } catch {
    return null;
  }
}

// Only allow http(s) URLs to be used as hrefs - anything else
// (javascript:, data:, ...) is an XSS vector.
function safeUrl(url: string): string | null {
  try {
    const { protocol } = new URL(url);
    return protocol === "https:" || protocol === "http:" ? url : null;
  } catch {
    return null;
  }
}

function FaviconImg({ url }: { url: string }) {
  const hostname = safeHostname(url);
  if (!hostname) return null;
  const src = `https://www.google.com/s2/favicons?domain=${hostname}&sz=32`;

  return (
    // biome-ignore lint/performance/noImgElement: external favicon URLs can't use next/image
    <img src={src} alt="" width={20} height={20} className="shrink-0" />
  );
}

export function VouchesGrid() {
  const vouches = useQuery(api.vouches.list);

  if (vouches === undefined) {
    return (
      <p className="mt-16 font-mono text-xs text-muted-foreground">
        loading...
      </p>
    );
  }

  if (vouches.length === 0) {
    return (
      <p className="mt-16 font-mono text-xs text-muted-foreground">
        no vouches yet.
      </p>
    );
  }

  return (
    <div className="mt-16 sm:mt-20">
      <div className="grid grid-cols-1 gap-px border hairline bg-border sm:grid-cols-2">
        {vouches.map((vouch) => {
          const href = safeUrl(vouch.url);
          if (!href) return null;
          return (
            <a
              key={vouch._id}
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="group relative block overflow-hidden bg-background px-6 py-6 transition-colors duration-300 hover:bg-foreground/[0.03]"
              style={rowColorStyle(vouch.colors)}
            >
              <DitherHover colors={vouch.colors} />
              <div className="relative flex items-center gap-4">
                <FaviconImg url={vouch.url} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-sans text-sm font-medium text-foreground transition-colors group-hover:text-[var(--row-color,var(--accent))]">
                    {vouch.name}
                  </p>
                  <p className="truncate font-mono text-xs text-muted-foreground">
                    {safeHostname(vouch.url) ?? vouch.url}
                  </p>
                </div>
                <ArrowUpRight className="size-4 shrink-0 text-muted-foreground/40 transition-all duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--row-color,var(--accent))]" />
              </div>
            </a>
          );
        })}
      </div>
    </div>
  );
}
