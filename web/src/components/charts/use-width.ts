"use client";

import { useCallback, useState } from "react";

/**
 * The width a chart really has, so it can be drawn at that size and its text
 * never shrinks. Give `ref` to the element around the drawing. It is measured
 * as the element appears, before anything is painted, and whenever it changes.
 * A window can shrink to nothing for a moment, as it does when the page is
 * saved as a picture, so a width of 0 is ignored.
 */
export function useWidth(initial = 0) {
  const [width, setWidth] = useState(initial);
  const ref = useCallback((el: HTMLElement | null) => {
    if (!el) return;
    const measure = () => {
      const now = Math.floor(el.getBoundingClientRect().width);
      if (now > 0 && el.parentElement?.clientWidth) setWidth(now);
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  return [ref, width] as const;
}
