"use client";

import { useEffect } from "react";

/**
 * Closes a chart's box when somebody taps anywhere else. Put
 * `data-chart-open` on the chart while its box is open.
 */
export function useTapAway(open: boolean, close: () => void) {
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!(e.target as Element).closest?.("[data-chart-open]")) close();
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  });
}
