import { sv } from '../../content/sv';

export function createHero(): HTMLElement {
  const h = sv.hero;
  const section = document.createElement('section');
  section.className = 'hero';
  section.id = 'top';
  section.setAttribute('aria-labelledby', 'hero-title');
  section.innerHTML = `
    <div class="hero__inner">
      <p class="kicker">${h.kicker}</p>
      <h1 class="hero__title" id="hero-title">${sv.site.title}</h1>
      <p class="hero__sub">${sv.site.subtitle}</p>
      <p class="hero__question">${h.question}</p>
      <a class="button" href="#bygg">${h.cta}</a>
    </div>
    <a class="hero__scroll" href="#bygg" aria-label="${h.scroll}"><span>${h.scroll}</span><i aria-hidden="true"></i></a>
    <p class="hero__note">${h.note}</p>`;
  return section;
}
