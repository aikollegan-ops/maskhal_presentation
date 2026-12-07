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
