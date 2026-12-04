# Progress log

One short entry per milestone: date, what was built, decisions taken, known issues. Newest at the bottom.

## Before M0 (prepared 2026-12-04)
- Project folder prepared with `CLAUDE.md`, `docs/PROJECT_BRIEF.md`, `docs/gymnasiearbete.md`, `.claude/agents/physics-reviewer.md` and `.gitignore`.
- `docs/morris-thorne-1988.pdf` was not yet in the folder (added locally in M0, see below).
- Next: M0.

## M0 Setup (2026-12-04)
- Built: Vite + TypeScript (strict) + Vitest + ESLint (typescript-eslint strict); folder structure from the brief; `src/config.ts` with `REPORT_URL` placeholder; `src/content/sv.ts` for Swedish text; "Under uppbyggnad" page in the Ljusringen style; GitHub Actions workflow (lint, test and build on PRs; deploy to Pages on `main`).
- Decisions: Vite `base` = `/maskhal_presentation/`. Source PDFs are kept out of git (`docs/*.pdf` ignored) because the repo is public and the articles are copyrighted. GSAP and Lenis are approved but not installed until M2. Removed the placeholder file "start av github" and `docs/LÄGG-IN-ARTIKELN.md`. The animated background is a decorative placeholder until the ray-traced hero in M4.
- Checked: `npm run lint`, `npm test` (2/2), `npm run build` pass; no console errors at 1440 px and 390 px. `.claude/agents/physics-reviewer.md` has valid frontmatter (name, description, tools Read/Grep/Glob, model opus, effort high); not run yet (first run at the end of M1).
- Known issues: GitHub Pages must be switched on by Edvin (Settings → Pages → Source: GitHub Actions); this session cannot change repo settings. `REPORT_URL` is a placeholder.
- Next: M1 physics core (Opus, high effort).
