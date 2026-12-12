import type { CSSProperties } from "react";

/** Sets --row-color, which a hovered row's title can take on, to the first of
    its colours. Without colours the row keeps the accent. */
export function rowColorStyle(colors: readonly string[] = []) {
  return colors[0]
    ? ({ "--row-color": colors[0] } as CSSProperties)
    : undefined;
}
