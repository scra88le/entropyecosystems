import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { badgesFor, chapters, intro } from "../../src/data/index";

// Smoke tests over the production build (run `npm run build` first).

const pages = [
  {
    path: "",
    current: "Intro",
    kicker: intro.kicker,
    title: intro.title,
    model: intro.model,
    badges: [] as string[],
  },
  ...chapters.map((c) => ({
    path: `${c.slug}/`,
    current: String(c.chapter),
    kicker: c.kicker,
    title: c.title,
    model: c.model,
    badges: badgesFor(c).map((b) => `Evidence: ${b.label}`),
  })),
];

function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
}

for (const p of pages) {
  test.describe(`/${p.path}`, () => {
    test("renders the shared layout without errors", async ({ page }) => {
      const errors = collectErrors(page);
      const response = await page.goto(p.path);
      expect(response?.status()).toBe(200);

      await expect(page.locator("header.top")).toBeVisible();
      const nav = page.getByRole("navigation", { name: "Chapters" });
      await expect(nav.getByRole("link")).toHaveCount(9);
      await expect(nav.locator('[aria-current="page"]')).toHaveText(p.current);

      await expect(page.locator(".kicker")).toHaveText(p.kicker);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(p.title);
      await expect(page).toHaveTitle(`${p.title} · Second Law → Biosphere`);

      // Badges must match chain.json exactly (and the intro has none).
      await expect(page.locator(".badge")).toHaveText(p.badges);

      await expect(page.getByRole("region", { name: `Live model: ${p.model}` })).toBeVisible();

      expect(errors).toEqual([]);
    });

    for (const [w, h] of [
      [1280, 800],
      [390, 844],
    ]) {
      test(`has no accessibility violations at ${w} × ${h}`, async ({ page }) => {
        await page.setViewportSize({ width: w, height: h });
        await page.goto(p.path);
        const { violations } = await new AxeBuilder({ page }).analyze();
        expect(violations.map((v) => `${v.id}: ${v.nodes.length} node(s)`)).toEqual([]);
      });
    }

    test("stacks the argument above the model on a phone", async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(p.path);
      const txt = await page.locator(".txt").boundingBox();
      const viz = await page.locator(".viz").boundingBox();
      expect(txt && viz).toBeTruthy();
      expect(viz!.y).toBeGreaterThanOrEqual(txt!.y + txt!.height - 1);
      expect(Math.round(txt!.width)).toBe(390);
    });
  });
}

test("chapter pages split 40/60 on a laptop", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("ch1/");
  const txt = await page.locator(".txt").boundingBox();
  expect(Math.round(txt!.width)).toBe(512);
  const viz = await page.locator(".viz").boundingBox();
  expect(viz!.y + viz!.height).toBeLessThanOrEqual(800);
});

test("every navigation link and the intro's links resolve", async ({ page, request }) => {
  await page.goto("");
  const hrefs = await page
    .locator("header a, main a")
    .evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).href));
  const internal = [...new Set(hrefs)].filter((h) => h.startsWith("http://localhost"));
  expect(internal.length).toBe(9); // the intro and eight chapters
  for (const href of internal) {
    const r = await request.get(href);
    expect(r.status(), href).toBe(200);
  }
});
