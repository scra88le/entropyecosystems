// @ts-check
import { defineConfig } from "astro/config";
import mdx from "@astrojs/mdx";
import svelte from "@astrojs/svelte";

// Served from GitHub Pages at https://scra88le.github.io/entropyecosystems/.
// For a custom domain, set `site` to it and `base` to "/".
export default defineConfig({
  site: "https://scra88le.github.io",
  base: "/entropyecosystems",
  trailingSlash: "ignore",
  integrations: [svelte(), mdx()],
});
