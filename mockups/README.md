# Mock-ups: the design spec

These nine pages are exported verbatim from the planning whiteboard
"Ecosystems from the second law: website plan" (exported 7 December 2026).
Each is a self-contained, working HTML page; open it directly in a browser.

| File | Page |
|---|---|
| `index.html` | Introduction · Why the biosphere is organised |
| `ch1.html` | Chapter 1 · The gradient |
| `ch2.html` | Chapter 2 · Order from flow |
| `ch3.html` | Chapter 3 · Replicators and power |
| `ch4.html` | Chapter 4 · Matter must cycle |
| `ch5.html` | Chapter 5 · Food webs |
| `ch6.html` | Chapter 6 · Working at the limit |
| `ch7.html` | Chapter 7 · Succession and climate |
| `ch8.html` | Chapter 8 · Open debates |

Model parameters in the mock-ups are illustrative, not calibrated.

Known differences between the mock-ups and CLAUDE.md, where CLAUDE.md wins:

- `ch7.html` shows a yellow "Supported" badge; the agreed table rates link 7
  Contested (pink), so the site shows Contested.
- Badge labels follow the table's wording, not the mock-ups': "Established" (not
  "Established physics"), "Link 3: Weak link" (not "Link 3: weak"), and
  "Strong (centrepiece)" (not "Strong · the centrepiece"). The intro's chain
  explorer labels link 5 "Strong"; when it is ported in Phase 1 it becomes
  "Strong (centrepiece)".
- `ch1.html`–`ch8.html` omit the "Intro" pill from the chapter navigation; the
  site uses the navigation from `index.html` (Intro, 1–8) on every page.

Deliberate changes made when porting the introduction and Chapter 1 (Phase 1):

- Text reworded after the science review: the intro lead no longer states
  maximum entropy production as fact; link 6 says "most of the energy" rather
  than "~90%" (not yet sourced); Ch 1 says "more than twenty times" (the
  model's ratio is ≈23); several explorer link descriptions are hedged to match
  their evidence rating. Every number now carries a citation.
- Explorer nodes name their evidence rating (or "broken" / "no cause") in
  words, so colour is not the only signal.
- The broken-chain message names downstream links by number:
  "Link 3 broken: links 4–7 lose their cause (…)".
- Where the model panel is narrower than about 760 px (desktop windows under
  about 1270 px), the chain wraps to two rows with the Sun and Space caps above
  and below; at phone width it runs down the page. The mock-up's single row
  overflows at those widths.
- The solar-temperature slider moves in 1 K steps (arrow keys: 50 K) so the
  sourced 5772 K default is not snapped to a grid.
- Muted text is darkened (#6b6656) to pass WCAG AA contrast.

Deliberate changes made when porting Chapter 2 (Phase 2):

- The model is a real simulation (2-D thermal lattice Boltzmann in a Web
  Worker), not the mock-up's drawn cells, so rolls take a few seconds to form
  or die away after the slider moves. Pause/Play and Reset buttons were added.
- The heat-flux panel shows a curve computed by the same model, not the
  mock-up's Nu = r^0.3 sketch. It follows the four-roll pattern; above about
  3 Ra_c a fresh start can settle into six rolls, so the live dot can sit below
  the line, and the caption says why.
- The temperature field is drawn at the layer's true 4:1 aspect with the plates
  labelled and a colour legend, and the heat-flux plot sits below it (beside it
  only on very wide panels). The mock-up squeezed both into one canvas.
- An extra readout gives entropy production from heat flow divided by its
  conduction value (equal to Nu in a steady state), and the slider label reads
  "Temperature difference, as Ra / Ra_c".
- A caption discloses the tiny random disturbance the model adds to stand in
  for a real fluid's noise.
- Text reworded after the science review. Bénard's 1900 cells are described
  as mainly surface-tension driven, with the buoyancy case credited to
  Rayleigh; the "cannot relax quickly enough" line is replaced by the
  buoyancy-versus-damping mechanism; the page says the rolls raise entropy
  production because they move heat faster, not in order to produce entropy.
  The sources line lists the papers actually cited (the mock-up's "Nielsen
  et al. 2020 §5" is not needed for this chapter's claims).
