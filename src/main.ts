import './style.css';
import { sv } from './content/sv';
import { startPlaceholderSky } from './render/placeholderSky';

function renderConstructionPage(root: HTMLElement): void {
  const t = sv.construction;
  root.innerHTML = `
    <section class="construction">
      <div class="construction__inner">
        <p class="kicker">${t.kicker}</p>
        <h1 class="title">${sv.site.title}</h1>
        <p class="subtitle">${sv.site.subtitle}</p>
        <p class="status" role="status"><span class="status__dot" aria-hidden="true"></span>${t.status}</p>
        <p class="body">${t.body}</p>
        <p class="source">${t.source}</p>
      </div>
    </section>`;
}

const app = document.querySelector<HTMLElement>('#app');
const sky = document.querySelector<HTMLCanvasElement>('#sky');
if (app) renderConstructionPage(app);
if (sky) startPlaceholderSky(sky, document.querySelector<HTMLElement>('.construction__inner'));
