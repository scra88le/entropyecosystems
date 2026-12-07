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

      // Header badges must match chain.json exactly (and the intro has none).
      await expect(page.locator(".txt .badges .badge")).toHaveText(p.badges);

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

test("every navigation link and the intro's links resolve", async ({ page, context }) => {
  await page.goto("");
  const origin = new URL(page.url()).origin;
  const hrefs = await page
    .locator("header a, main a")
    .evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).href));
  const internal = [...new Set(hrefs)].filter((h) => new URL(h).origin === origin);
  expect(internal.length).toBe(9); // the intro and eight chapters
  // Load each in the browser (not the request client), so the check also runs behind a proxy.
  const tab = await context.newPage();
  for (const href of internal) {
    const r = await tab.goto(href);
    expect(r?.status(), href).toBe(200);
  }
});

test.describe("causal-chain explorer", () => {
  const explorer = (page: Page) =>
    page.getByRole("region", { name: "Live model: Causal-chain explorer" });

  test("steps through the links and shows each one's detail", async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto("");
    const ex = explorer(page);
    const detail = ex.getByRole("region", { name: "Selected link" });
    await expect(detail.getByRole("heading")).toContainText("1 · Sustained gradient");
    await expect(detail.locator(".badge")).toHaveText("Evidence: Established");

    await ex.getByRole("button", { name: "Next link" }).click();
    await expect(detail.getByRole("heading")).toContainText("2 · Dissipative structures");
    await ex.getByRole("button", { name: "Previous link" }).click();
    await ex.getByRole("button", { name: "Previous link" }).click();
    await expect(detail.getByRole("heading")).toContainText("7 · Working at the limit");
    await expect(detail.locator(".badge")).toHaveText("Evidence: Contested");
    await expect(detail).toContainText("Chapters 6–7");
    expect(errors).toEqual([]);
  });

  test("breaking a link strikes out everything downstream, and restoring undoes it", async ({
    page,
  }) => {
    await page.goto("");
    const ex = explorer(page);
    await ex.getByRole("button", { name: /Replicators appear/ }).click();
    await ex.getByRole("button", { name: "Break link 3" }).click();

    await expect(ex.locator(".msg")).toHaveText(
      "Link 3 broken: selection for power, matter must cycle, food webs and diversity and working at the limit all lose their cause.",
    );
    const nodes = ex.locator(".node");
    await expect(nodes.nth(1)).not.toHaveClass(/\boff\b/);
    for (const i of [2, 3, 4, 5, 6]) await expect(nodes.nth(i)).toHaveClass(/\boff\b/);
    await expect(nodes.nth(2)).toContainText("broken");
    await expect(nodes.nth(3)).toContainText("no cause");

    await ex.getByRole("button", { name: "Restore all" }).click();
    await expect(ex.locator(".msg")).toHaveText(/^All seven links intact/);
    await expect(ex.locator(".node.off")).toHaveCount(0);
  });

  test("cites every temperature it shows", async ({ page }) => {
    await page.goto("");
    const temps = explorer(page).locator(".temps");
    for (const short of ["Prša et al. 2016", "Fixsen 2009", "Kleidon 2023"]) {
      await expect(temps.getByRole("link", { name: short })).toHaveAttribute("href", /doi\.org/);
    }
  });
});
