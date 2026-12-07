@docs/PROJECT_BRIEF.md

# Project memory

Read in this order at the start of every session:
1. `docs/PROJECT_BRIEF.md` (imported above): the full specification. Source of truth.
2. `docs/PROGRESS.md`: what has been done and what milestone is next.
3. `docs/gymnasiearbete.md`: Edvin's school project, conventions and Swedish terminology (read when writing site text).

Hard rules (details in the brief):
- Work milestone by milestone. Stop after each one and wait for Edvin to write "fortsätt".
- Physics conventions: signature (−,+,+,+), G = c = 1 internally, lengths in units of r0. Never change them.
- No invented numbers, quotes or comparisons. No approximate physics.
- Site text in Swedish, code and comments in English.
- Edvin is on the Pro plan: use the physics-reviewer subagent only at the end of M1, M4 and M6; no other subagents without asking.

<!-- Claude Code: add your own project notes (commands, structure, decisions) BELOW this line. Do not edit or remove anything above it. -->

## Project notes (added in M0)

**Commands** (Node ≥ 20.19, tested with Node 22)
- `npm install` once, then `npm run dev` (dev server at http://localhost:5173/maskhal_presentation/)
- `npm test` (Vitest, `tests/**/*.test.ts`), `npm run lint` (ESLint, typescript-eslint strict), `npm run typecheck`
- `npm run build` (type check + Vite build to `dist/`), `npm run preview` to serve the build

**Structure**
- `src/physics/` pure physics (no DOM/WebGL), `src/workers/` Web Workers, `src/render/` WebGL/Three.js and shaders, `src/ui/` sections and state, `src/content/sv.ts` all Swedish text, `src/config.ts` (`REPORT_URL`, theme tokens), `tests/` Vitest.
- Intro (chapter 01) and journey: `src/ui/sections/intro.ts`, figures `src/ui/intro/scenes.ts` (one `SceneId` per step, drawn from scroll progress p and time t), exact figure geometry `src/physics/intro.ts`. Presenter keys (PageDown/PageUp) in `layout.ts`. `REPORT_READY` hides report links until `REPORT_URL` is set.

**Physics core (M1)**
- Import from `src/physics` (index re-exports everything). Build a wormhole with `makeWormhole(params)`, check it with `checkWormhole`, then `buildGeometryTable(w, lMax, n, report.embeddingLimitR)` for everything parametrized by l.
- Throat integrals use r = r0 + u² (`Wormhole.q`); geodesics carry signed u as well as l. Tidal functions return per unit length; use `bodyTidalToSI` for the acceleration across the body.
- Swedish number formatting: `src/ui/format.ts`.

**Deploy**
- `.github/workflows/deploy.yml`: on every PR it runs lint, tests and build; on push to `main` it also deploys `dist/` to GitHub Pages (repo Settings → Pages → Source: GitHub Actions).
- Vite `base` is `/maskhal_presentation/` (the repository name). Live URL: https://aikollegan-ops.github.io/maskhal_presentation/

**Workflow in this project**
- Work happens on a branch and lands on `main` through a pull request that Edvin approves after each milestone.

**Design** (chosen by Edvin: "Ljusringen")
- Display font Cormorant Garamond (italic), text font Manrope, accent `#e3c48f` (champagne), background `#12151d` (lifted from #07080b after Edvin asked for a brighter site). Dark theme only. Math from Edvin's report (intro, metric, b, Φ, stress–energy) is always visible; only advanced simulation math is hidden behind "Visa avancerad matematik" (body class `math-on`, elements `.math-only`).
- Approved extra runtime dependencies: GSAP (ScrollTrigger) and Lenis, for scroll animation. Install them when first needed. Ask Edvin before adding any other.

**Sources and copyright**
- Never commit the Morris & Thorne PDF or any other copyrighted source (the repo is public). `docs/*.pdf` is in `.gitignore`. Keep `docs/morris-thorne-1988.pdf` only in the local working copy so the physics reviewer can read it. In the Claude project, copies are in the project files under `kallor/`.
- `docs/lobo-2016.pdf` (Lobo 2016, arXiv:1604.02082) is optional background only; Morris & Thorne and the brief are the authority.

**UI (M2)**
- `src/ui/state.ts` is the global `Store` (`store.state`, `store.current` = sliders' wormhole, `store.effective` = last valid wormhole, `store.subscribe`). Sections read `effective`; only the builder shows `current`.
- Add a section: build it with `createBand(id)` from `src/ui/sections/shared.ts`, register it in `src/ui/layout.ts`, and call `attachInvalidOverlay` there. Plots use `Plot` in `src/ui/plot.ts`; equations use `tex()` (KaTeX).
- Runtime deps now: GSAP, Lenis, KaTeX.

**3D and paths (M3)**
- `src/render/embeddingView.ts` is the Three.js scene (own orbit camera; load it with `loadEmbeddingView()` from `src/render/loadView.ts`, never import it statically). `src/render/surfaceData.ts` is pure data (testable without WebGL). Runtime deps now also include three.
- Geodesic launches: `traceRay` in `src/physics/rays.ts`; angle θ from the direction towards the throat. Use `store.radialMap()` (exact, |l| ≤ 400) for surfaces and geodesics.

**Ray tracer (M4)**
- Table: `planRayTable` + `traceRaySamples` / `buildRayTable` in `src/physics/rayTable.ts`; in the UI use `RayTableChannel` (`src/render/rayTableClient.ts`, worker pool), then `RayTracerView.setTable` (`src/render/rayTracer.ts`). Shader math is mirrored in `src/render/cpuRender.ts` (tests, build-time fallback via `scripts/fallbackPlugin.ts`); keep them in sync.
- Frame: +Z = camera's angular position, throat at −Z; α from −Z; sky dir = cos ψ ẑ + sin ψ ê_⊥. Orbit = `setSky` (no new table). M6 adds aberration/Doppler per pixel before the lookup.
- Headless Chromium uses SwiftShader: frame rate and first-frame time there say nothing about real GPUs.

**Flight (M6)**
- `src/physics/flight.ts` (aberration, Doppler, stations); `FlightTables` (`src/render/flightTables.ts`) + `RayTracerView.setFlight`. Traveler frame: motion along −z; a table whose camera is on Sida B is reached by flipping z (parity). Static camera on Sida B is mirrored in x (`MIRROR_X`). `traceCpuFlightPixel` in `cpuRender.ts` mirrors the flight shader for tests.
- Colour shift = black-body model (B(λ, D T)/B(λ, T) per channel) in `skyShaders.ts`. Skies are natural on both sides (Edvin's choice, replaces the brief's colour coding).
