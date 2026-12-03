import { useEffect, useRef } from "react";
import { useSearchParams } from "react-router-dom";

export const HIGHLIGHT_PARAM = "highlight";
const HIGHLIGHT_CLASSES = ["ring-2", "ring-primary", "ring-offset-2", "ring-offset-background"];
const HIGHLIGHT_MS = 2500;

/** The id in "?highlight=14", or null. */
export function useHighlightId() {
  const [searchParams] = useSearchParams();
  return searchParams.get(HIGHLIGHT_PARAM);
}

/**
 * Opening a notification links to a list page with "?highlight=<id>". Once the
 * list has loaded (`ready`), the element marked data-highlight-id="<id>" is
 * scrolled into view, focused for keyboard and screen-reader users, and
 * outlined for a moment. Then the parameter is dropped so a reload does not
 * repeat it. Nothing is fetched: the page already loaded the list.
 */
export function useHighlightFromUrl(ready) {
  const [searchParams, setSearchParams] = useSearchParams();
  const id = searchParams.get(HIGHLIGHT_PARAM);
  const done = useRef(null);
  const timer = useRef(null);

  // The timer outlives the URL change below; clear it only on unmount.
  useEffect(() => () => window.clearTimeout(timer.current), []);

  useEffect(() => {
    if (!ready || !id || done.current === id) return;
    const element = document.querySelector(`[data-highlight-id="${CSS.escape(id)}"]`);
    if (!element) return;
    done.current = id;

    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    element.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "center" });
    if (!element.hasAttribute("tabindex")) element.setAttribute("tabindex", "-1");
    element.focus({ preventScroll: true });
    element.classList.add(...HIGHLIGHT_CLASSES);
    element.setAttribute("data-highlighted", "true");

    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      element.classList.remove(...HIGHLIGHT_CLASSES);
      element.removeAttribute("data-highlighted");
    }, HIGHLIGHT_MS);

    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      next.delete(HIGHLIGHT_PARAM);
      return next;
    }, { replace: true });
  }, [ready, id, setSearchParams]);
}
