import { sv } from '../../content/sv';
import { REPORT_URL } from '../../config';

export type SectionId = keyof typeof sv.chapters;

export const CHAPTER_ORDER: readonly SectionId[] = [
  'intro', 'bygg', 'exotisk', 'form', 'banor', 'se', 'resan', 'overlever', 'flyg', 'om',
];

/** Create a full-width band with a numbered chapter header. */
export function createBand(id: SectionId): { section: HTMLElement; body: HTMLElement } {
  const c = sv.chapters[id];
  const n = String(CHAPTER_ORDER.indexOf(id) + 1).padStart(2, '0');
  const section = document.createElement('section');
  section.className = 'band';
  section.id = id;
  section.setAttribute('aria-labelledby', `${id}-title`);
  section.innerHTML = `
    <div class="band__inner">
      <header class="chapter reveal">
        <span class="chapter__num" aria-hidden="true">${n}</span>
        <h2 class="chapter__title" id="${id}-title">${c.title}</h2>
        <p class="chapter__lead">${c.lead}</p>
      </header>
      <div class="band__body"></div>
    </div>`;
  const body = section.querySelector<HTMLElement>('.band__body');
  if (!body) throw new Error('band body missing');
  return { section, body };
}

export function readMoreLink(): string {
  return `<a class="readmore" href="${REPORT_URL}" target="_blank" rel="noopener">${sv.readMore} →</a>`;
}

/** Band for a section that a later milestone builds. */
export function createUpcoming(id: SectionId): HTMLElement {
  const { section, body } = createBand(id);
  section.classList.add('band--upcoming');
  const m = (sv.chapters[id] as { milestone?: string }).milestone ?? '';
  body.innerHTML = `<p class="upcoming reveal"><span class="upcoming__tag">${sv.upcoming.tag} ${m}</span>${sv.upcoming.body}</p>`;
  return section;
}
