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

Deliberate changes made when porting Chapters 4 and 6 (Phase 3):

- Ch 4: the badge reads "Strong (centrepiece)" (table wording). A Pause/Play
  button was added, because the model animates for more than five seconds; the
  stacked bar labels each box in words; the throughput trace has a dashed line
  at the steady state for the current decomposition rate.
- Ch 4 text adds, after the science review, that Morowitz's theorem guarantees
  a cycle but not a living one, that life's role rests on the earlier links
  (heredity is assumed), and that Earth is only nearly closed to matter. The
  theorem is cited to Morowitz 1968 and his 1974 PNAS paper; Nielsen et al.
  2020 §4.1 is cited for Earth as a closed system.
- Ch 6: the mock-up plotted power and entropy production and said entropy
  production "peaks close by". In this model the work ends up as heat at the
  cold side, so entropy production is exactly P / T_c and peaks at the same
  flux. The plot instead shows heat flux × efficiency = power, each line scaled
  to its own maximum, with a marker at maximum power; entropy production is a
  readout, and the text explains the coincidence and why maximum power and
  maximum entropy production are still different claims.
- Ch 6 adds a "J at maximum power" readout, says the outputs are not estimates
  for Earth, and explains why the efficiency at maximum power has the
  Curzon–Ahlborn form.

Deliberate changes made when porting Chapters 3 and 5 (Phase 4):

- Ch 3: the badges read "Link 3: Weak link" and "Link 4: Supported" (table
  wording). P = r·η is labelled useful power, not captured power, after the
  science review: r alone is the capture rate, and fitness tracking the useful
  part is Odum and Pinkerton's sharpening of Lotka. The readout "Power vs
  maximum" became "Mean power ÷ maximum" (the population mean of r(1 − r)
  divided by ¼). Under reduced motion the run button reads "Run 50
  generations" and computes them at once.
- Ch 3 text adds that heredity is assumed (the weak link), Lotka's own caveat
  that efficiency can win where energy is scarce, that entropy production is a
  by-product of selection for useful power, and how this maximum-power point
  differs from Chapter 6's (an assumed trade-off reached by selection, rather
  than a gradient worn down by its own heat engine). Odum and Pinkerton are
  cited through Hall & McWhirter 2023, which reviews them.
- Ch 5: "lost as heat" became "not passed on: respired as heat by consumers, or
  to detritus and decomposers", and the red heat branches became hatched
  "not passed on" branches. Levels below 1 unit are greyed and labelled. The
  "roughly a tenth" default is cited to Cushman 2023 §4.
- Ch 5 text adds that, in a steady state, extra levels share the dissipation of
  a given primary production rather than adding to it (though faster nutrient
  cycling can raise primary production), and names ascendency and eco-exergy
  without modelling them. Ulanowicz is cited through Nielsen et al. 2020.

Deliberate changes made when porting Chapters 7 and 8 (Phase 5):

- Ch 7: the badge reads "Contested" (pink), following the table for link 7;
  the mock-up's "Supported" was a mock-up error (Anthony's choice). The slider
  runs to 400 years (the oldest stand in Nielsen et al. 2020 §7.6.2), "Let it
  regrow" plays the recovery, and a fourth readout gives surface cooling
  relative to bare ground. A dotted line marks the Sahara's 2% for reference.
  The curves stay illustrative, as on the mock-up; satellite data is a later
  phase.
- Ch 7 text, after the science review, says the Amazon–Sahara contrast in
  evapotranspiration is mostly water supply, that Nielsen's Fig. 20 compares
  sites rather than tracking one forest through time, and that 25 °C is an
  upper figure relative to surroundings. Kleidon et al. 2000 (on the mock-up)
  is not cited: it is not in the verified sources, and Kleidon 2023 §3.3
  covers the vegetation–climate link.
- Ch 8: the six principles each have a claim, evidence, main objection and
  where it fits, with citations and links to the related chapters. Each has a
  single framing (physics or ecology); maximum power is listed under physics,
  with its ecological advocates named. The page closes the argument and notes
  that both main sources are written by advocates of particular principles.
- Layout: on wide model panels (600 px and up) the Ch 8 principle list and the
  detail card sit side by side; the mock-up stacks them. Narrow panels and
  phones stack them as on the mock-up. Ch 7 labels its three lines directly on
  the chart instead of using a colour legend, so colour is not the only signal.

Changes made in the Phase 6 tidy-up:

- Ch 3: the histogram bars are darker than the mock-up's #9db4d8 (2.1:1 on
  white): #7590c4 reaches 3.2:1, and the power and efficiency lines have a
  thin white casing where they cross the bars.
- Ch 5: the model is called "Food chain", not "Food-web Sankey", because it is
  a straight chain drawn with bands rather than a web.
