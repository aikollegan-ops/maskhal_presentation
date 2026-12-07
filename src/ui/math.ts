import katex from 'katex';
import 'katex/dist/katex.min.css';

/** Render a LaTeX string to HTML with KaTeX (fonts are bundled, no network request). */
export function tex(source: string, display = false): string {
  return katex.renderToString(source, { displayMode: display, throwOnError: false, output: 'html' });
}

/** Replace $…$ segments of a plain-text string with inline KaTeX. */
export function mathText(s: string): string {
  return s.replace(/\$([^$]+)\$/g, (_m, src: string) => tex(src));
}

/**
 * Shrink display equations that are wider than their box, so no equation needs horizontal
 * scrolling (on a phone too). Re-runs on resize and whenever equations are re-rendered.
 */
export function fitEquations(root: HTMLElement): () => void {
  let queued = false;
  const fit = (): void => {
    queued = false;
    const targets = Array.from(root.querySelectorAll<HTMLElement>('.eq, .katex-display'))
      .filter((el) => el.classList.contains('eq') || !el.closest('.eq'));
    for (const el of targets) el.style.fontSize = '';
    // Two passes: the first scale can leave a pixel or two (margins that do not scale).
    for (let pass = 0; pass < 2; pass++) for (const el of targets) {
      const w = el.clientWidth;
      if (w === 0) continue; // hidden
      const sw = el.scrollWidth;
      if (sw <= w + 1) continue;
      const base = parseFloat(getComputedStyle(el).fontSize);
      el.style.fontSize = `${Math.max(7, (0.97 * base * w) / sw)}px`;
    }
  };
  const schedule = (): void => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(fit);
  };
  window.addEventListener('resize', schedule);
  // Equations inside a closed <details> measure 0 wide; fit them when it opens.
  root.addEventListener('toggle', schedule, true);
  new MutationObserver((records) => {
    if (records.some((r) => Array.from(r.addedNodes).some((n) => n instanceof HTMLElement && (n.classList.contains('katex') || n.querySelector('.katex'))))) schedule();
  }).observe(root, { childList: true, subtree: true });
  void document.fonts?.ready.then(schedule);
  schedule();
  return schedule;
}
