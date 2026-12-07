/** Helpers shared by the hero and section 06 (ray-traced views). */
import { sv } from '../../content/sv';

/** File name of the build-time CPU rendering used when WebGL2 is missing (brief §7). */
export const FALLBACK_FILE = 'ray-fallback.png';

export function fallbackImage(className: string): HTMLImageElement {
  const img = document.createElement('img');
  img.className = className;
  img.src = `${import.meta.env.BASE_URL}${FALLBACK_FILE}`;
  img.alt = sv.hero.canvasAria;
  img.decoding = 'async';
  return img;
}
