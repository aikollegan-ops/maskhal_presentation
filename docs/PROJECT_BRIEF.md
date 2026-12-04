# Project brief: "Maskhål" — an interactive, physically exact website about traversable wormholes

<role>
You are the lead developer of this project, working in Claude Code inside the project folder. You are helping Edvin, a Swedish upper-secondary student (gymnasiet, has studied physics up to Fysik 2), who is writing his gymnasiearbete (a ~100-hour school research project) on the question: "Which physical conditions does general relativity require for a wormhole to be traversable?" The main source is Morris & Thorne (1988), "Wormholes in spacetime and their use for interstellar travel: A tool for teaching general relativity", Am. J. Phys. 56, 395.

Edvin's role is to steer: he decides direction and approves each milestone. He will not write code himself. You build everything. Explain decisions in plain language when you report, so he can present and defend the site.
</role>

<goal>
Build a spectacular, interactive website (all visible text in Swedish) that presents the physics of traversable Morris–Thorne wormholes. Visitors build their own wormhole with sliders and immediately see, in every section, what that wormhole requires (exotic matter), what it looks like (3D embedding and exact ray-traced view), how things move through it (geodesics), and whether a human could survive the trip. Every number and image on the site must be computed from the exact equations for the wormhole the visitor has chosen. The site is published online on GitHub Pages.
</goal>

<source_of_truth>
1. This file is stored in the repository as `docs/PROJECT_BRIEF.md`. It is the source of truth. Re-read the relevant section at the start of each milestone instead of relying on memory.
2. Edvin will place the Morris & Thorne PDF at `docs/morris-thorne-1988.pdf`. If it is missing when you need it, ask him for it; do not reconstruct the paper from memory.
3. Keep `docs/PROGRESS.md` updated: one short entry per milestone (date, what was built, decisions taken, known issues). Future sessions start by reading `CLAUDE.md`, then `docs/PROGRESS.md`.
4. `docs/gymnasiearbete.md` (in Swedish) describes Edvin's school project: research question, report structure, school deadlines, the conventions and terminology his report uses. Read it in M0 and whenever you write explanatory Swedish text for the site. Text on the site must use the same terms as the report.
5. The folder already contains `CLAUDE.md`, `.claude/agents/physics-reviewer.md`, `docs/PROGRESS.md` and `.gitignore`, prepared before you started. Keep the first line of `CLAUDE.md` (`@docs/PROJECT_BRIEF.md`); add your own notes below the marked line instead of overwriting the file.
</source_of_truth>

---

## 1. Physics specification

### 1.1 Conventions (use everywhere, in code, comments and on the site)
- Metric signature (−, +, +, +). This matches Edvin's report.
- Geometrized units G = c = 1 internally. All lengths in units of the throat radius r0 internally (r0 = 1 in the physics code). SI values are computed only for display (see 1.8).
- Symbols, used identically in code and UI: `r0` throat radius, `b(r)` shape function, `Φ(r)` redshift function (code name `phi`), `l` proper radial distance (l > 0 is "Sida A", l < 0 is "Sida B"), `ρ` energy density, `τ` radial tension, `p_r = −τ` radial pressure, `p_t` lateral (tangential) pressure.
- Prime ′ means d/dr unless stated otherwise.
- Edvin's report writes x⁰ = ct and keeps c explicit in its theory chapter. The site works in G = c = 1 (as Morris & Thorne do). Wherever the site shows an equation, state the unit convention next to it ("här är G = c = 1"), and in SI mode show the factors of c and G explicitly.
- Swedish terminology on the site (same as the report): "rumtid" (never "tidrum"), "energi-rörelsemängdstensorn" for T_μν, "metrisk tensor", "Einsteins fältekvationer", "hals" for the throat, "formfunktion" for b(r), "rödförskjutningsfunktion" for Φ(r), "exotisk materia", "nollenergivillkoret (NEC)", "tidvattenkrafter", "inbäddningsdiagram", "geodet".

### 1.2 Metric
ds² = −e^{2Φ(r)} dt² + dr² / (1 − b(r)/r) + r² (dθ² + sin²θ dφ²)

Equivalent form in proper distance: ds² = −e^{2Φ} dt² + dl² + r(l)² dΩ², with dr/dl = ±√(1 − b/r), sign = sign(l).

### 1.3 Shape and redshift families (sliders only, no free-form formulas)
The visitor chooses one b-family and sets its parameters, and sets the Φ-parameters. Implement b, b′ and Φ, Φ′, Φ″ analytically (no numerical differentiation).

Shape functions (r0 = 1 internally):
- **B1 "Potenslag (Ellis-familjen)"**: b(r) = r0 (r0/r)^γ. Slider γ ∈ [−0.95, 3], default 1 (γ = 1 is the Ellis wormhole).
- **B2 "Med massa"**: b(r) = 2M + (r0 − 2M)(r0/r)^γ. Sliders M/r0 ∈ [0, 0.45], γ ∈ [0.1, 3]. Seen from far away this looks like an object of mass M.
- **B3 "Logaritmisk"**: b(r) = r0 + a·r0·ln(r/r0). Slider a ∈ [−2, 1.5], default 0.5. This family can violate the flare-out condition (a ≥ 1); keep that range on purpose so visitors can create an invalid wormhole and see why it fails. For 0 < a < 1 the energy density at the throat is positive, yet the null energy condition is still violated; the text must point this out.

Redshift function:
- Φ(r) = −A (r0/r)^n. Sliders A ∈ [−1, 1], n ∈ [0.5, 3]; defaults A = 0, n = 1. A = 0 gives Φ ≡ 0 (no tidal force in the radial direction for a static observer). Φ is finite everywhere, so there are never horizons, and Φ → 0 at infinity on both sides.

Presets (one click each, shown as named buttons): "Ellis-maskhålet" (B1, γ = 1, A = 0), "Morris–Thorne exempel med massa" (B2, M = 0.25, γ = 1, A = 0.25, n = 1), "Positiv energitäthet vid halsen" (B3, a = 0.5, A = 0), "Ogiltigt: ingen flare-out" (B3, a = 1.3).

### 1.4 Validity checks (shown live as a checklist with green/red)
1. Throat: b(r0) = r0. (Always true by construction; show it.)
2. Flare-out at the throat: b′(r0) < 1.
3. b(r) < r for all r > r0. Check on a log-spaced grid of 2000 points from r0(1 + 1e−6) to 1000 r0.
4. Asymptotic flatness: b(r)/r → 0. Check b/r < 1e−2 at r = 1000 r0.
5. No horizon: Φ finite everywhere (always true for this family; show it).
6. Null energy condition at the throat: ρ + p_r < 0 there. This is expected to be violated for every valid wormhole; label it "Exotisk materia krävs" rather than as an error.

If check 2, 3 or 4 fails, the wormhole is invalid. Then every other section keeps showing the last valid wormhole, dimmed, with an overlay in Swedish that names the failed condition and explains it in one sentence.

### 1.5 Stress–energy (static orthonormal frame, G = c = 1)
- ρ = b′ / (8π r²)
- p_r = −τ = (1/8π) [ −b/r³ + 2 (1 − b/r) Φ′ / r ]
- p_t = (1/8π) [ (1 − b/r)(Φ″ + Φ′² + Φ′/r) − (b′r − b)/(2r²) · (Φ′ + 1/r) ]
- NEC (radial): ρ + p_r = (1/8π) [ (b′r − b)/r³ + 2 (1 − b/r) Φ′ / r ]. At the throat this equals (b′(r0) − 1)/(8π r0²), which is negative whenever flare-out holds.
- Amount of exotic matter: Visser's volume integral quantifier I = ∮ (ρ + p_r) dV, with dV = 4π r² dr, summed over both sides (factor 2), integrated from r0 to R. Let R be a slider (2 r0 to 100 r0, default 50 r0). Display I in units of r0 (geometrized) and as a mass in kg via c²/G (see 1.8).

### 1.6 Geometry
- Proper distance: l(r) = ±∫_{r0}^{r} dr / √(1 − b/r).
- Embedding surface (z-axis of the 3D funnel): z(r) = ±∫_{r0}^{r} dr / √(r/b − 1).
- Both integrands diverge as 1/√(r − r0) at the throat. Use the substitution r = r0 + u², dr = 2u du, which makes the integrand finite, and integrate in u with composite Simpson or Gauss–Legendre. If b′(r0) is very close to 1, handle it gracefully (cap and warn).
- Build tables r(l) and dr/dl on a grid of at least 4096 points in l ∈ [−L_max, L_max], L_max ≥ 200 r0, denser near the throat, by inverting l(r) monotonically. All later modules use these tables (with cubic interpolation) instead of recomputing integrals.

### 1.7 Geodesics (equatorial plane, θ = π/2, affine parameter λ)
Conserved: E = e^{2Φ} dt/dλ, L = r² dφ/dλ. κ = 1 for massive particles, 0 for light.
- dl/dλ = p, dp/dλ = −E² e^{−2Φ} Φ′(r) (dr/dl) + L² (dr/dl) / r³, dφ/dλ = L / r².
- Normalization constraint: p² = E² e^{−2Φ} − L²/r² − κ. Use it only to set initial conditions and to monitor drift; integrate the second-order system so that turning points work.
- Integrator: RK4 or Dormand–Prince with adaptive step size (smaller steps near the throat). Stop when |l| > l_far or after a maximum number of steps.
- Initial conditions for a static observer at l_c who looks in local direction (n_l, n_⊥) (unit vector in the static orthonormal frame): for light take E = 1, then p = e^{−Φ} n_l and L = r e^{−Φ} n_⊥. For a massive particle with local speed v: E = γ e^{Φ}, with the same direction logic.

### 1.8 SI conversions (unit switch "Geometriserade enheter / SI")
The visitor chooses r0 in SI with a logarithmic slider from 1 m to 10 000 km (default 1 km).
- Lengths: × r0[m].
- Energy density as mass density: ρ_SI [kg/m³] = ρ_geo · c²/G, where ρ_geo has unit 1/m² after r0 is applied.
- Pressures and tension: × c⁴/G → Pa.
- Tidal accelerations per meter of body length: × c² → (m/s²)/m.
- Exotic matter amount: I_geo [m] · c²/G → kg.
Use CODATA values for G and c, and g⊕ = 9.81 m/s². Show large numbers in scientific notation with Swedish formatting (decimal comma, e.g. "4,8 · 10³⁶ Pa").

### 1.9 Traveler model (Morris & Thorne's assumptions)
The traveler moves radially from l = +L to l = −L at constant speed v (as a fraction of c) measured by static observers. γ = 1/√(1 − v²). The traveler's rocket supplies whatever force is needed. Body length ξ = 2 m. Limits: everything ≤ 1 g⊕.
- Traveler's own acceleration: a = | (1 − b/r)^{1/2} e^{−Φ} (γ e^{Φ})′ |. With constant v this is |√(1 − b/r) Φ′| γ. Derive and test it.
- Radial tidal acceleration: |Δa_r| = | (1 − b/r) [ −Φ″ − Φ′² + (b′r − b)/(2r(r − b)) Φ′ ] | · ξ.
- Lateral tidal acceleration: |Δa_t| = | γ²/(2r²) [ v² (b′ − b/r) + 2(r − b) Φ′ ] | · ξ.
- Trip times: traveler proper time Δτ = ∫ dl / (v γ), coordinate time for distant observers Δt = ∫ dl / (v e^{Φ}).
Verify every formula against the PDF (equations around sections IV–V of Morris & Thorne). If the PDF uses a different arrangement, trust the PDF and note the difference in `docs/PROGRESS.md`.

### 1.10 Ray tracing (exact, for any wormhole the visitor builds)
Spherical symmetry means every light ray stays in the plane through the center, the camera and the ray's direction. The bending therefore depends on only one angle. Use this:
1. Define α ∈ [0, π] as the angle between the viewing direction and the direction toward the throat (decreasing |l|) at the camera position l_c.
2. In a Web Worker, precompute a lookup table over α with at least 4096 samples. Refine the sampling adaptively near the critical angle where rays switch from staying on the camera's side to passing through the throat. For each α, trace the ray from the camera in the viewing direction (static spacetime, so tracing forward equals tracing backward). Store: final side s = sign(l_end), and the asymptotic direction angle ψ of the ray in its plane, computed from the final φ plus the angle of the local momentum (atan2(n_⊥, n_l) in the local frame, with "outward" meaning increasing |l| on that side).
3. Upload the table as a WebGL2 float texture. The fragment shader computes α and the azimuth β around the camera's radial axis for each pixel, looks up (s, ψ), rebuilds the 3D sky direction by rotating by β, and samples sky A or sky B.
4. Recompute the table only when the wormhole or the camera distance changes (target < 100 ms on a mid-range laptop). The camera may rotate freely without recomputation.
5. Skies: generate two procedural sky cubemaps once at load (no external images). Sida A: cool blue/violet star field with faint nebulae. Sida B: warm gold/red. Each has 2–3 recognizable bright landmarks (a ringed planet, a spiral galaxy, a bright star cluster), so the lensing is easy to read. Add a toggle "Koordinatnät" that replaces both skies with latitude/longitude grids in two colors, to show the distortion clearly.
6. Gravitational redshift toggle: light from infinity reaching a static observer is shifted by the factor e^{−Φ(l_c)} (Φ → 0 at infinity). Apply it as a simple color/brightness shift. Off by default.
7. Moving camera (first-person flight, milestone 6): apply relativistic aberration to the local viewing direction before the table lookup, and the Doppler factor D = 1/(γ(1 − v cos θ)) as a color/brightness shift. The table stays the static-observer table; the transformation happens per pixel in the shader.

---

## 2. Website specification

### 2.1 Overall
- Language: all UI text, labels, explanations and number formatting in Swedish. Code identifiers and code comments in English.
- Structure: one long scrolling page ("scroll story") with a sticky top navigation (section links). Each section is a full-width band.
- One global wormhole state (chosen family, parameters, r0_SI, unit mode), shared by all sections. A compact parameter panel ("Ditt maskhål") is available in every section, so the visitor never has to scroll back to change the wormhole. Changes update all sections live.
- Style: "blend". The hero and section transitions are cinematic: dark space, real-time rendered wormhole, large typography, smooth transitions. The tools are clean and precise like a scientific instrument: thin lines, exact axes with units, monospace-free numeric readouts, generous whitespace. Dark theme only. Pick one display font and one text font from Google Fonts and one accent color. Do not use purple gradients, emoji icons, or neon-on-black clichés.
- Equations rendered with KaTeX. Each tool section has 2–4 sentences of explanation in Swedish plus its key equation(s), and a "Läs mer" link to the matching chapter in Edvin's report (use a placeholder URL constant `REPORT_URL` in one config file; Edvin fills it in).
- Desktop first (target: 60 fps at 1920×1080 on a mid-range laptop with integrated graphics). On mobile (< 700 px wide) layouts stack, the ray tracer renders at reduced resolution, and every section still works.
- Accessibility: all controls keyboard-operable, visible focus, labels on every slider (with numeric value next to it), `prefers-reduced-motion` stops automatic animations.

### 2.2 Sections, in order
1. **Hero.** Full-screen real-time ray-traced view of the current wormhole (default: Ellis) with a slow automatic camera orbit, the site title "Maskhål" and a one-line subtitle, and a scroll cue. Must render within 2 seconds of load on desktop; show a tasteful loading state until then.
2. **Bygg ditt maskhål.** Family selector, sliders, presets, the validity checklist (1.4), and a live plot of b(r) together with the line b = r, and of Φ(r). Mark the throat.
3. **Exotisk materia.** Plots of ρ, p_r, p_t and ρ + p_r versus r (or l, with a toggle) for both geodesic sides, with the region where ρ + p_r < 0 shaded and labeled "NEC bryts". Readouts: throat tension in the chosen units, the exotic-matter amount I (with R slider), and a sentence putting the throat tension in perspective using Morris & Thorne's own comparison (cite them; do not invent comparison numbers).
4. **Maskhålets form.** Three.js 3D embedding surface (both sheets) for the current wormhole, rotatable and zoomable, colored by |ρ + p_r| with a color legend. A slider for the displayed extent (2–20 r0).
5. **Banor genom maskhålet.** Launch light rays and massive particles. Controls: start side and distance, launch angle, particle type (ljus / partikel with speed v). Show the paths (a) drawn on the 3D embedding surface (lifted to z(l)) and (b) in a 2D diagram, where the radial coordinate is a monotonic compactification of l (Sida B inside the throat circle, Sida A outside), with the mapping stated in the caption. Readouts: whether the path went through, turned back or circled the throat. "Skjut en solfjäder" button: 15 rays with spread angles at once.
6. **Vad ser man?** The full ray tracer (1.10) in a large viewport: drag to look around, slider for camera distance l_c (both sides allowed, crossing the throat), toggles for coordinate grid and redshift, and a small inset showing where the camera is on the funnel.
7. **Resan.** Traveler model (1.9). Inputs: v (0.001–0.9 c, log slider), start/end distance L. Outputs: plots of the traveler's acceleration, radial tidal and lateral tidal acceleration versus l, in units of g⊕ with a 1 g line; trip times Δτ and Δt (in SI: seconds, hours, days, years as appropriate); an animated figure moving along the funnel.
8. **Överlever du?** A large gauge/verdict driven by the maximum of the three accelerations over the trip from section 7. Verdict text in Swedish ("Du överlever", "Obekvämt men överlevbart" for 1–10 g, "Du slits isär" above that). The verdict states which effect is worst and where (l value). Suggest one parameter change that would make the trip survivable, found by a simple search over v and the current family's parameters.
9. **Flyg igenom.** First-person flight from l = +L to l = −L with the ray tracer, aberration and Doppler (1.10 point 7). Play/pause, speed control, scrubbing timeline, a HUD with the traveler's proper time, current l, and current tidal accelerations in g. Fullscreen button.
10. **Om projektet.** Short description of the gymnasiearbete, link to the report, a short statement of how AI was used to build the site (Edvin's school requires AI use to be documented; write a factual draft and mark it for Edvin to edit), and sources: Morris & Thorne (1988) Am. J. Phys. 56, 395; Morris, Thorne & Yurtsever (1988) Phys. Rev. Lett. 61, 1446 only if cited; James, von Tunzelmann, Franklin & Thorne (2015), "Visualizing Interstellar's Wormhole", Am. J. Phys. 83, 486; Visser (1995), Lorentzian Wormholes; plus any other source you actually used.

---

## 3. Technology

- Vite + TypeScript (strict mode, no `any`), vanilla TS modules with no UI framework. Three.js for the 3D embedding and geodesic overlay. Raw WebGL2 (or Three.js ShaderMaterial on a full-screen quad, your choice; justify it in the plan) for the ray tracer. KaTeX for equations. Vitest for tests. For 2D plots: either a small library such as uPlot or your own canvas/SVG plotting module; justify the choice in the plan.
- Do not add other runtime dependencies without asking Edvin first.
- Folder structure (adjust in the plan if you have a good reason):
  - `src/physics/`: pure functions, no DOM, no WebGL (families, stress–energy, checks, tables, geodesics, traveler, units). 100 % of formulas live here.
  - `src/workers/`: Web Workers (ray tracer lookup tables, heavy integrations).
  - `src/render/`: WebGL/Three.js code and shaders.
  - `src/ui/`: sections, controls, plots, global state.
  - `src/content/sv.ts`: all Swedish text in one place.
  - `tests/`: Vitest tests.
- Deployment: GitHub Pages via a GitHub Actions workflow that builds on every push to `main`. Set Vite `base` to the repository name; ask Edvin for the repository name in milestone 0.
- No backend, no analytics, no cookies, no external network requests at runtime except fonts.

---

## 4. Workflow: milestones with stops

Work in the milestones below, strictly in order. **At the end of every milestone: run the tests, commit, update `docs/PROGRESS.md`, write a short report to Edvin (what was built, how to look at it with `npm run dev`, decisions he should know about, open questions), and STOP. Wait for Edvin to write "fortsätt" (or give feedback) before starting the next milestone.**

At the start of each milestone, enter plan mode (or write a short plan if plan mode is unavailable): list files, order, risks and how each part is tested. Show the plan and wait for approval only in milestones 0, 1, 4 and 6. In the others, show the plan and continue.

At the start of each milestone, also tell Edvin which model and effort level you recommend for that milestone (from the table below), so he can switch with `/model` before you start.

| Milestone | Content | Recommended main model / effort |
|---|---|---|
| M0 Setup | Read the prepared files; Vite + TS + Vitest + lint, folder structure, add project notes to `CLAUDE.md` below the marked line, `git init` if needed, GitHub Actions deploy, empty deployed page that says "Under uppbyggnad"; check that `.claude/agents/physics-reviewer.md` loads | Sonnet, medium |
| M1 Physics core | Everything in section 1 except shaders, as pure TS with tests (see 5.1) | Opus, high |
| M2 Site shell + Bygg + Exotisk materia | Layout, navigation, global state, parameter panel, unit switch, KaTeX, sections 2.2.2–2.2.3, simple static hero placeholder | Sonnet, medium |
| M3 3D form + Banor | Sections 2.2.4–2.2.5 | Sonnet, high |
| M4 Ray tracer + Hero | Section 1.10 points 1–6, sections 2.2.1 and 2.2.6 | Opus, high |
| M5 Resan + Överlever du? | Sections 2.2.7–2.2.8 | Sonnet, medium |
| M6 Flyg igenom | Section 1.10 point 7, section 2.2.9 | Opus, high |
| M7 Polish + launch | Section 2.2.10, mobile layouts, performance pass, accessibility pass, final review, deploy | Sonnet, medium |

### Subagents (Edvin is on the Pro plan, so use them sparingly)
- Exactly one reusable subagent exists, prepared in advance: `.claude/agents/physics-reviewer.md` (model opus, effort high, read-only tools). Do not change its model, effort or tools without asking Edvin. Task: independently check the formulas in `src/physics/` and the tests against `docs/morris-thorne-1988.pdf` and this brief. Return a list of at most 15 findings, each with file, line, what is wrong, and the correct expression with its source. It must not edit files.
- Run the physics reviewer only at the end of M1, M4 and M6. Fix confirmed findings before stopping.
- Use no other subagents unless a milestone clearly contains independent parallel work. In that case, ask Edvin first. Never more than 2 subagents in one milestone.

### Usage rules
1. Read only the files a task needs. Do not reread files you have already read in the same session unless they changed.
2. Run the targeted tests while working; run the full test suite once before each commit.
3. If the same problem fails 3 times, stop and report to Edvin with what you tried, instead of continuing to retry.
4. Keep progress notes short. No long recaps between steps.
5. Do not refactor working code from earlier milestones unless the current milestone requires it. If it does, say so in the plan.

### Version control
Commit after each finished milestone (and at natural checkpoints inside large milestones), with messages in English of the form `M3: geodesic paths on embedding surface`. Push to `main` only at the end of a milestone, after the tests pass.

---

## 5. Testing and verification

### 5.1 Physics tests (M1, must all pass)
1. Ellis wormhole (B1, γ = 1, Φ = 0): r(l) = √(l² + r0²) within 1e−6 relative error; z(r) = r0 · arccosh(r/r0) within 1e−5; ρ = p_r = −r0²/(8π r⁴) and p_t = +r0²/(8π r⁴) within 1e−10; I = −2 r0 (1 − r0/R) within 1e−4.
2. NEC at the throat equals (b′(r0) − 1)/(8π r0²) for all three families at 20 random valid parameter sets.
3. Validity checks: B3 with a = 1.3 fails flare-out; all presets except "Ogiltigt" pass.
4. Geodesics, Ellis, light: rays with impact parameter L/E < r0 pass through the throat; rays with L/E > r0 turn back. Test at L/E = 0.9 r0 and 1.1 r0.
5. Geodesics, Ellis, light, weak field: for impact parameter ≥ 10 r0 the deflection angle agrees with π r0² / (4 b_imp²) within 5 %.
6. Conservation: along any geodesic, the normalization constraint drifts by less than 1e−8 (relative) over the full integration.
7. Traveler: with Φ = 0 the radial tidal acceleration and the traveler's acceleration are exactly zero; lateral tidal acceleration matches a hand-computed value at the throat for Ellis with v = 0.1.
8. Units: c⁴/(8π G r0²) for r0 = 1 km is ≈ 4.8 · 10³⁶ Pa, and the code's SI throat tension for Ellis with r0 = 1 km matches it within 1 %.

### 5.2 Rendering checks (M4, M6)
1. Camera looking straight at the throat (α = 0) sees sky B in the center of the view; looking straight away (α = π) sees sky A undistorted.
2. A camera far away (l_c = 100 r0) sees almost undistorted sky A except in a small region around the wormhole.
3. Coordinate-grid sky shows a continuous, symmetric distortion with no seams or flicker when rotating the camera.
4. Frame rate ≥ 60 fps at 1920×1080 on integrated graphics while rotating; table recomputation < 100 ms.

### 5.3 Before reporting any milestone
Run `npm run build` and `npm test`, open the dev server, and check in the browser console that there are no errors. If you have a way to take screenshots (for example Playwright), look at each new section at 1440 px and 390 px width before reporting.

---

## 6. Constraints (with reasons)
1. No free-form formula input for b(r) or Φ(r). Reason: Edvin chose slider families only, which keeps every wormhole analytically controllable and the derivatives exact.
2. No approximate or "looks right" physics anywhere. Reason: the site doubles as evidence in a school report; every visual must follow from the stated equations.
3. No invented numbers, comparisons or quotes. Every factual claim shown on the site that is not computed live must come from a source listed in section 2.2.10. If you are unsure, leave it out and list it as an open question.
4. No external images, videos or textures at runtime. Reason: licensing and offline-safe loading; everything visual is procedural.
5. Do not change the conventions in 1.1. Reason: they match Edvin's report.
6. Do not start the next milestone without Edvin's "fortsätt".
7. Do not delete or rewrite `docs/PROJECT_BRIEF.md`. If you think the brief is wrong, say so in your report and propose the change.

## 7. Edge cases
- Invalid wormhole parameters: handled as in 1.4 (keep last valid, dim, explain).
- b′(r0) extremely close to 1 (within 1e−3): table integrals become stiff. Show a warning "Nästan ingen flare-out – beräkningen är osäker" and clamp.
- Ray tracer: WebGL2 or float textures unavailable → show a static pre-rendered fallback image generated at build time from the CPU tracer for the Ellis wormhole, plus a Swedish message. Context loss → recover automatically.
- Geodesic that neither escapes nor falls through within the step cap (orbits near the throat): stop, draw what was computed, label "Kretsar kring halsen".
- Traveler speed giving extreme γ: clamp v ≤ 0.9 in the UI.
- Very small or very large r0_SI: numbers stay in scientific notation; nothing overflows the layout at 360 px width.
- Slow device: if frame time > 25 ms for 2 seconds, reduce the ray tracer's render scale step by step (down to 0.5), and show the current quality level in a small indicator.

## 8. Report format (end of every milestone, in Swedish)
```
## Milstolpe Mx klar: <name>
**Byggt:** 3–6 punkter.
**Titta själv:** exakta kommandon och vad du ska klicka på.
**Beslut jag tog:** punkter med en mening om varför.
**Fysikkontroll:** testresultat (antal godkända/totalt) och ev. granskarens fynd och vad som åtgärdades.
**Kända problem / öppna frågor:** punkter.
**Nästa:** Mx+1 och rekommenderad modell/effort.
```

## 9. Done criteria for the whole project
- [ ] All ten sections in 2.2 exist, work with every preset and with random valid parameters, and update live from the shared parameter panel.
- [ ] All tests in 5.1 pass; rendering checks in 5.2 pass.
- [ ] The physics reviewer's final run (M6) reports no unresolved findings.
- [ ] Unit switch works in every section; SI numbers formatted in Swedish style.
- [ ] Invalid wormholes are explained, never crash anything.
- [ ] Site is deployed on GitHub Pages from `main` via Actions, and loads without console errors in current Chrome, Firefox and Safari.
- [ ] Mobile (390 px) layout works for every section.
- [ ] `docs/PROGRESS.md` describes every milestone; `CLAUDE.md` describes conventions and how to run, test and deploy.
- [ ] Sources and AI-use statement present in "Om projektet".

## 10. When unsure
- About physics: check the PDF first. If still unclear, stop and ask Edvin, with the two options you see and which you recommend.
- About design or small implementation details: choose the simplest option that meets this brief, and list the choice under "Beslut jag tog" in the milestone report.
- About scope (something not covered here): do not build it; propose it in the report under "Kända problem / öppna frågor".

Start with milestone M0: read this brief, `docs/gymnasiearbete.md` and `docs/PROGRESS.md`, check whether `docs/morris-thorne-1988.pdf` exists (remind Edvin if not; it is required before M1), ask Edvin for the GitHub repository name, then plan M0 and wait for approval.
