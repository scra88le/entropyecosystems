# Second Law → Biosphere

An explorable explanation for readers with a scientific background. It argues that ecosystem
structure is the **expected** outcome of the second law of thermodynamics on a planet like Earth,
and lets readers run, and break, each step of the argument.

Live site: <https://scra88le.github.io/entropyecosystems/> (deployed from `master`).

The brief, the evidence ratings and the rules for code and science are in [`CLAUDE.md`](CLAUDE.md).
The design spec is the set of mock-ups in [`mockups/`](mockups/).

## Develop

Needs Node 22.23 or later.

```bash
npm install
npm run dev          # local dev server
npm test             # Vitest: models and data
npm run build        # type-check and production build into dist/
npm run test:e2e     # Playwright smoke tests against the build (run build first)
npm run lint         # ESLint and Prettier check
```

## Layout

```
src/
  pages/        index.mdx, ch1.mdx … ch8.mdx
  layouts/      BaseLayout.astro (head, top bar, navigation)
  components/   ChapterLayout, EvidenceBadge, Equation, Cite, Placeholder
  models/       pure TypeScript models, each with a .test.ts beside it
  viz/          one Svelte view per model
  data/         chain.json (evidence ratings), chapters.json, sources.json
  styles/       tokens.css (design tokens from the mock-ups)
tests/e2e/      Playwright smoke tests
mockups/        design spec exported from the planning whiteboard
```

## Deploy

`.github/workflows/deploy.yml` builds and deploys to GitHub Pages on every push to `master`.
Pull requests run `.github/workflows/ci.yml` (lint, tests, build, browser smoke tests).

The site is served under `/entropyecosystems/`. For a custom domain, change `site` and `base` in
`astro.config.mjs`.
