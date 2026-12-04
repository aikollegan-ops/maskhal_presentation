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

## M1 Physics core (2026-12-04)
- Built (all in `src/physics/`, pure TS): `families.ts` (B1/B2/B3, Φ, analytic derivatives, ranges, presets), `validity.ts` (the six checks, "almost no flare-out" flag, embedding limit), `stressEnergy.ts` (ρ, τ, p_r, p_t, NEC, Visser integral I), `quadrature.ts` (Gauss–Legendre 8), `geometry.ts` (l(r), z(r), r(l) tables, Hermite interpolation), `geodesics.ts` (Dormand–Prince 5(4), launch from a static observer, outcome through/back/orbiting, asymptotic direction ψ), `traveler.ts` (acceleration, radial and lateral tides, trip times), `units.ts` (SI conversions, CODATA G, exact c). `src/ui/format.ts`: Swedish number formatting ("4,8 · 10³⁶").
- Decisions:
  - Throat substitution r = r0 + u², with q = (r − b)/u² computed via expm1/log1p, so dl/du and dz/du are finite and smooth (no cancellation near the throat).
  - Tables: 4097 points on l ∈ [−200, 200], l_k = sinh(c s_k), c = asinh(L_max): spacing ≈ 0.003 r0 at the throat. r(l) found by Newton on the exact integral, so table values are exact to ~1e−14; between points cubic Hermite with exact derivatives (dr/dl, d²r/dl² = (b − b′r)/(2r²), dz/dl = √(b/r)).
  - Geodesics integrate the brief's (l, p, φ) system and also carry signed u (du/dλ = p/(dl/du)) so r and dr/dl are exact instead of interpolated. Same geodesic in a second chart, not an approximation. Constraint drift ~1e−12.
  - Check 4 uses |b/r| < 1e−2 (b is negative far out for B3 with a < 0). Effect: B3 with a ≲ −1.59 counts as not asymptotically flat within 1000 r0.
  - B3 with a < 0: embedding z(r) exists only where b ≥ 0, i.e. r ≤ r0·e^(−1/a) (Edvin chose to draw the surface only there, with an explanation).
  - "Almost no flare-out" (1 − b′(r0) < 1e−3): flagged for the warning; values are not altered, since the u-substitution stays finite and exact while b′(r0) < 1.
  - Radial tidal written as |(1 − b/r)(−Φ″ − Φ′²) + (b′r − b)Φ′/(2r²)|, identical to M&T Eq. (47a) via (1 − b/r)/(r − b) = 1/r, finite at the throat.
- Checked against the PDF: Box 3 (ρ, τ, p, tidal constraints), Eqs. (41), (43), (47a), (47b), (49)–(51). All brief formulas match; differences are notation only: M&T call the throat radius b0, and their trip goes l = −l1 → +l2 whereas the brief's goes +L → −L.
- Tests: 46/46 (all eight §5.1 items, plus p_t vs M&T's conservation law, Eq. (43) by numerical differentiation, trip times, edge cases, formatting). Ellis weak-field deflection agrees with π r0²/(4b²) to 0.6 % at b = 10 r0.
- Physics reviewer: no physics errors. Five minor findings, four fixed (z near the embedding limit, ξ helper `bodyTidalToSI`, range guards on lOfR/zOfR, rounding edge in formatting); the fifth needed no action.
- Known issues: geodesic speed for the M4 ray tracer (4096+ rays in < 100 ms) is untested; the integrator tolerance is a parameter for that. Duration formatting (s/h/dagar/år) waits for M5.
- Next: M2 site shell + Bygg + Exotisk materia (Sonnet, medium).
