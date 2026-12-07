/** Section 10: Om projektet (brief §2.2.10). */
import { sv } from '../../content/sv';
import { REPORT_READY, REPORT_URL } from '../../config';
import { createBand } from './shared';

const REPO_URL = 'https://github.com/aikollegan-ops/maskhal_presentation';

/** Turn the URLs in a reference into links (the text itself is fixed content from sv.ts). */
function linkify(s: string): string {
  return s.replace(/https:\/\/[^\s]+?(?=[\s)]|$)/g, (u) => `<a href="${u}" target="_blank" rel="noopener">${u}</a>`);
}

export function createAboutSection(): HTMLElement {
  const t = sv.about;
  const { section, body } = createBand('om');
  body.innerHTML = `
    <div class="about">
      <div class="about__main reveal">
        <h3 class="about__h">${t.projectTitle}</h3>
        ${t.project.map((p) => `<p>${p}</p>`).join('')}
        <p class="about__by"><span>${t.authorLabel}</span> ${t.author}</p>
        <div class="about__links">
          ${REPORT_READY ? `<a class="button" href="${REPORT_URL}" target="_blank" rel="noopener">${t.report}</a>` : `<span class="about__soon">${t.reportSoon}</span>`}
          <a class="button button--ghost" href="${REPO_URL}" target="_blank" rel="noopener">${t.code}</a>
        </div>
      </div>
      <div class="card about__ai reveal">
        <h3 class="card__title">${t.aiTitle} <span class="about__draft">${t.aiDraft}</span></h3>
        ${t.ai.map((p) => `<p>${p}</p>`).join('')}
      </div>
      <div class="about__sources reveal">
        <h3 class="about__h">${t.sourcesTitle}</h3>
        <ol class="refs">${t.sources.map((s) => `<li>${linkify(s)}</li>`).join('')}</ol>
        <h3 class="about__h about__h--small">${t.toolsTitle}</h3>
        <p class="about__tools">${t.tools}</p>
        <a class="hero__scroll about__top" href="#top">${t.top}</a>
      </div>
    </div>`;
  return section;
}
