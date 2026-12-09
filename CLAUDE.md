# Second Law → Biosphere

An explorable-explanation website for readers with a scientific background. It argues that
ecosystem structure and order are the expected outcome of the second law of thermodynamics
on a planet like Earth, and lets readers run, and break, each step of that argument.

Owner: Anthony. British English throughout.

## The thesis (do not overstate it)

On a planet with a sustained energy gradient (sunlight in at ~5,800 K, heat out at ~255 K)
and almost no exchange of matter with space, networks of self-copying, matter-cycling
dissipative structures (ecosystems) are the **expected** steady state.

Say "expected", never "inevitable": link 3 (the origin of heredity) is assumed, not derived.
Every page must keep that distinction.

## The seven-link chain and its evidence ratings

These ratings are agreed. Evidence badges on the site must match this table exactly.
Change a rating only when Anthony asks.

| Link | Claim | Rating | Badge | Chapter |
|---|---|---|---|---|
| 1 | Sustained gradient: Earth exports ~1 W m⁻² K⁻¹ of entropy | Established | green | Ch 1 |
| 2 | Gradients past a threshold self-organise into dissipative structures | Established | green | Ch 2 |
| 3 | Some structures become autocatalytic and self-copying | Weak link | pink | Ch 3 |
| 4 | Competing replicators are selected for power capture (Lotka) | Supported | yellow | Ch 3 |
| 5 | Energy flow through a materially closed system forces matter cycles (Morowitz) | Strong (centrepiece) | green | Ch 4 |
| 6 | Patchy gradients and trophic layers favour many dissipators | Supported | yellow | Ch 5 |
| 7 | Mature systems operate near a thermodynamic limit; which one depends on the process | Contested | pink | Ch 6–7 |

Chapter 8 ("Open debates") compares the rival extremum principles: maximum exergy
storage, maximum exergy degradation, maximum entropy production, minimum dissipation,
maximum power and ascendency.

## Site structure

- `/` Introduction: the argument as four premises and a conclusion, plus the causal-chain
  explorer (step through, or break a link and see what downstream loses its cause).
- `/ch1` … `/ch8`: one chapter per link (see the table). Every chapter page uses the same
  layout: top bar with chapter navigation; left 40% text (kicker, title, evidence badge,
  argument, key equation, "Try:" prompt, sources); right 60% live model.

The design spec is the HTML in `/mockups`. Match it unless Anthony agrees a change.

## Stack

- Astro with Svelte islands; chapter text in MDX
- D3 for charts and Sankeys; regl (WebGL) for the convection model; Web Workers for any
  simulation that takes more than ~5 ms per frame
- KaTeX for equations
- Vitest for model maths; Playwright for screenshots and smoke tests
- Static build deployed to GitHub Pages by GitHub Actions
- Data pipeline (Python) runs only in GitHub Actions, on a schedule; it reuses the
  twoenginesandanocean pipeline where it can

## Repository layout

```
src/
  pages/            index.mdx, ch1.mdx … ch8.mdx
  components/       ChapterLayout.astro, EvidenceBadge.svelte, Equation.astro,
                    Cite.astro, ChainExplorer.svelte
  models/           one pure TypeScript module per model, each with a .test.ts beside it
  viz/              one Svelte view per model; views import models, never the reverse
  data/             chain.json (the table above), sources.json (every citation)
data-pipeline/      Python jobs for CERES, MODIS, FLUXCOM (run in Actions only)
mockups/            design spec exported from the planning whiteboard
.github/workflows/  deploy.yml, data.yml
```

## Commands

- `npm run dev`: local dev server
- `npm run build`, then `npm run preview`: production build and preview
- `npm test`: Vitest (models)
- `npm run test:e2e`: Playwright
- `npm run lint`: ESLint and Prettier check

## Rules for code

- **Models are pure functions** in `src/models/`: inputs in, outputs out, no DOM and no
  globals. Stochastic models take a seed.
- **SI units everywhere.** Name the unit in every exported parameter's JSDoc,
  e.g. `/** absorbed flux, W m⁻² */`.
- **Test first.** Each model has tests for its known values and invariants before its view
  is written (anchor values below).
- **Every parameter is either sourced or labelled illustrative.** Sourced values carry a key
  into `sources.json`; illustrative ones are shown as such on the page.
- **Performance:** 60 fps on a mid-range laptop; usable on a phone. Respect
  `prefers-reduced-motion`.
- **Accessibility:** every control has a label; colour is never the only signal; models
  have a text readout of their key numbers.

### Test anchors

- Entropy budget (Ch 1): solar constant 1361 W m⁻², albedo 0.3 → absorbed J ≈ 238 W m⁻²,
  emission temperature Tₑ ≈ 255 K, entropy export (4/3)(J/Tₑ − J/T☉) ≈ 1.19 W m⁻² K⁻¹
  with T☉ = 5772 K.
- Convection (Ch 2): onset of convection between rigid plates at Ra_c ≈ 1708.
- Replicator arena (Ch 3): with P = r(1 − r), the population mean of r converges towards 0.5
  from any starting value.
- Cycling box model (Ch 4): N + B + D is conserved to within numerical tolerance; with
  u = 3, m = 0.3, d = 0.3 the steady state is N = 0.1, B = D = 0.45; with d = 0 the
  throughput decays towards zero.
- Food chain (Ch 5): F_n = F_0 εⁿ; energy not passed on at each step (respired as heat or sent
  to detritus) = F_n − F_(n+1).
- Two-box heat engine (Ch 6): with R = 240 W m⁻², T_c = 255 K and a maximum temperature
  difference of 60 K, power peaks at J ≈ 0.53 R (close to R/2); entropy production is
  never negative.

## Rules for science and text

- Distinguish **entropy**, **entropy production** and **specific entropy production**
  (per unit mass). Most published disputes come from mixing them up.
- Use Prigogine's balance dS = dᵢS + dₑS with dᵢS ≥ 0. Do not describe life as feeding on
  "negentropy"; describe it as exporting entropy and degrading gradients.
- The Gibbs entropy is S = −k Σ pᵢ ln pᵢ (with the minus sign).
- Do not treat maximum power, maximum entropy production and minimum dissipation as the
  same principle. Follow Kleidon (2023): no single principle applies to every process.
- Every number shown to readers carries a citation from `sources.json`.
- Paraphrase sources; quote only when the exact wording matters, and then briefly.
- Keep the evidence badge, the text and the "expected, not inevitable" framing consistent
  on every page.

## Key sources

Entries marked "check" have not been verified yet: confirm the details before adding them
to `sources.json`.

- Nielsen, Müller, Marques, Bastianoni & Jørgensen (2020). Thermodynamics in ecology: an
  introductory review. *Entropy* 22(8), 820. doi:10.3390/e22080820
- Cushman (2023). Entropy, ecology and evolution: toward a unified philosophy of biology.
  *Entropy* 25, 405. doi:10.3390/e25030405
- Kleidon (2023). Working at the limit: a review of thermodynamics and optimality of the
  Earth system. *Earth System Dynamics* 14, 861–896. doi:10.5194/esd-14-861-2023
- Lo (2023). Unifying ecology and climate with nonequilibrium thermodynamics. Climate Water
  Project (Substack). Advocacy piece: use for framing, not as evidence.
- Morowitz (1968). *Energy Flow in Biology* (check edition and publisher).
- Lindeman (1942). The trophic-dynamic aspect of ecology. *Ecology* (check volume and DOI).
- Curzon & Ahlborn (1975). Efficiency of a Carnot engine at maximum power output.
  *American Journal of Physics* 43, 22–24 (check DOI).
- Kleidon et al. (2000), Schneider & Kay (1994), Paltridge (1975), Ulanowicz, Odum,
  Lotka (1922): check each before citing.

## How to work

1. Start every phase in **plan mode**. Propose the files and steps; wait for approval.
2. Work on a branch named `phase-N-short-name`; commit in small steps.
3. For model work, use the **model-builder** subagent. Before opening a PR on any chapter,
   run the **science-reviewer** subagent and then the **ui-checker** subagent.
4. Open a PR with a summary, screenshots and any open questions. Do not merge without
   Anthony's approval.

## Secrets

Never store API keys, tokens or credentials in the repo or on Anthony's laptop. Jobs that
need them run in GitHub Actions and read them from repository secrets.
