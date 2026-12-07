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
