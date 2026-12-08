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

/**
 * Load a page and wait until its model island has hydrated. Until then the server-rendered
 * controls are inert, so a click would be lost (noticeable on the live site, where scripts
 * arrive later than from the local preview server).
 */
async function gotoReady(page: Page, path: string) {
  await page.goto(path);
  await page.locator(".viz").scrollIntoViewIfNeeded();
  await page.waitForFunction(() => !document.querySelector("astro-island[ssr]"));
}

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
    await gotoReady(page, "");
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
    await gotoReady(page, "");
    const ex = explorer(page);
    await ex.getByRole("button", { name: /Replicators appear/ }).click();
    await ex.getByRole("button", { name: "Break link 3" }).click();

    await expect(ex.locator(".msg")).toHaveText(
      "Link 3 broken: links 4–7 lose their cause (selection for power; matter must cycle; food webs and diversity; working at the limit).",
    );
    const nodes = ex.locator(".node");
    await expect(nodes.nth(1)).not.toHaveClass(/\boff\b/);
    for (const i of [2, 3, 4, 5, 6]) await expect(nodes.nth(i)).toHaveClass(/\boff\b/);
    await expect(nodes.nth(2)).toContainText("broken");
    await expect(nodes.nth(3)).toContainText("no cause");

    const restoreAll = ex.getByRole("button", { name: "Restore all" });
    await restoreAll.click();
    await expect(ex.locator(".msg")).toHaveText(/^All seven links intact/);
    await expect(ex.locator(".node.off")).toHaveCount(0);
    // It stays focusable once there is nothing left to restore.
    await expect(restoreAll).toBeFocused();
    await expect(restoreAll).toHaveAttribute("aria-disabled", "true");
  });

  test("names each link's evidence rating in words, not just by colour", async ({ page }) => {
    await gotoReady(page, "");
    const ex = explorer(page);
    await expect(
      ex.getByRole("button", { name: /Replicators appear.*Evidence: Weak link/ }),
    ).toBeVisible();
    await expect(ex.locator(".node .foot").nth(4)).toHaveText(
      "Evidence:\u00a0Strong (centrepiece)",
    );
  });

  test("announces the reader's selection", async ({ page }) => {
    await gotoReady(page, "");
    const ex = explorer(page);
    await ex.getByRole("button", { name: "Next link" }).click();
    await expect(ex.locator(".visually-hidden[aria-live]")).toHaveText(
      "Link 2 of 7: Dissipative structures. Evidence: Established.",
    );
  });

  for (const [width, height] of [
    [1280, 800],
    [1024, 768],
    [900, 700],
    [800, 600],
  ]) {
    test(`keeps the chain inside its panel at ${width}×${height}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await gotoReady(page, "");
      const ex = explorer(page);
      await expect(ex.locator(".node")).toHaveCount(7);
      const panel = (await ex.boundingBox())!;
      for (const box of [
        await ex.locator(".end.space").boundingBox(),
        await ex.locator(".node").last().boundingBox(),
      ]) {
        expect(box!.x + box!.width).toBeLessThanOrEqual(panel.x + panel.width + 0.5);
      }
      const overflow = await ex.locator(".chain").evaluate((el) => el.scrollWidth - el.clientWidth);
      expect(overflow).toBeLessThanOrEqual(0);
      const nodeOverflow = await ex
        .locator(".node")
        .evaluateAll((els) => Math.max(...els.map((el) => el.scrollWidth - el.clientWidth)));
      expect(nodeOverflow).toBeLessThanOrEqual(0);
    });
  }

  test("hides Step through when the reader prefers reduced motion", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await gotoReady(page, "");
    const ex = explorer(page);
    await expect(ex.getByRole("button", { name: "Next link" })).toBeVisible();
    await expect(ex.getByRole("button", { name: "Step through" })).toHaveCount(0);
  });

  test("cites every temperature it shows", async ({ page }) => {
    await gotoReady(page, "");
    const temps = explorer(page).locator(".temps");
    for (const short of [
      "Prša et al. 2016",
      "Fixsen 2009",
      "Stephens et al. 2015",
      "CODATA 2018",
    ]) {
      await expect(temps.getByRole("link", { name: short })).toHaveAttribute("href", /doi\.org/);
    }
  });
});

test.describe("Ch 1 entropy-budget model", () => {
  const readouts = (page: Page) =>
    page.getByRole("region", { name: "Live model: Entropy budget" }).locator(".readouts b");

  test("shows the CLAUDE.md anchor values at the defaults", async ({ page }) => {
    const errors = collectErrors(page);
    await gotoReady(page, "ch1/");
    await expect(readouts(page)).toHaveText(["238 W m⁻²", "255 K", "1.19 W m⁻² K⁻¹", /^\d+%$/]);
    await expect(page.getByLabel("Albedo")).toHaveValue("0.3");
    await expect(page.getByLabel("Solar temperature")).toHaveValue("5772");
    expect(errors).toEqual([]);
  });

  test("raising the albedo lowers absorbed sunlight and entropy export; Reset restores", async ({
    page,
  }) => {
    await gotoReady(page, "ch1/");
    const r = readouts(page);
    await expect(r.nth(0)).toHaveText("238 W m⁻²");
    await page.getByLabel("Albedo").fill("0.5");
    await expect(r.nth(0)).toHaveText("170 W m⁻²"); // 1361 × 0.5 / 4
    const exportText = await r.nth(2).textContent();
    expect(parseFloat(exportText!)).toBeLessThan(1.19);

    await page.getByRole("button", { name: "Reset" }).click();
    await expect(r).toHaveText(["238 W m⁻²", "255 K", "1.19 W m⁻² K⁻¹", /^\d+%$/]);
  });

  test("the solar temperature changes entropy export but not the energy budget", async ({
    page,
  }) => {
    await gotoReady(page, "ch1/");
    const r = readouts(page);
    await page.getByLabel("Solar temperature").fill("3000");
    await expect(r.nth(0)).toHaveText("238 W m⁻²");
    await expect(r.nth(1)).toHaveText("255 K");
    await expect(r.nth(2)).not.toHaveText("1.19 W m⁻² K⁻¹");
  });
});

test.describe("Ch 2 convection model", () => {
  const model = (page: Page) =>
    page.getByRole("region", { name: "Live model: Rayleigh–Bénard convection" });
  const readouts = (page: Page) => model(page).locator(".readouts b");

  test("starts below onset: still fluid, conduction only", async ({ page }) => {
    const errors = collectErrors(page);
    await gotoReady(page, "ch2/");
    await expect(model(page).getByLabel(/Temperature difference/)).toHaveValue("0.6");
    await expect(readouts(page).nth(0)).toHaveText("Conduction");
    await expect(readouts(page).nth(1)).toHaveText("1.00");
    await expect(readouts(page).nth(2)).toHaveText("Rac ≈ 1708");
    expect(errors).toEqual([]);
  });

  test("past the threshold, rolls form and carry more heat; the field shows both hot and cold", async ({
    page,
  }) => {
    const errors = collectErrors(page);
    await gotoReady(page, "ch2/");
    await model(page)
      .getByLabel(/Temperature difference/)
      .fill("3");
    await expect(readouts(page).nth(0)).toHaveText("Convection", { timeout: 20_000 });
    await expect
      .poll(async () => parseFloat((await readouts(page).nth(1).textContent()) ?? "0"), {
        timeout: 20_000,
      })
      .toBeGreaterThan(1.1);

    // The canvas is drawn: it holds reddish (hot) and bluish (cold) pixels.
    const colours = await model(page)
      .locator("canvas")
      .first()
      .evaluate((c: HTMLCanvasElement) => {
        const { data } = c.getContext("2d")!.getImageData(0, 0, c.width, c.height);
        let hot = 0;
        let cold = 0;
        for (let i = 0; i < data.length; i += 4 * 97) {
          if (data[i] > data[i + 2] + 60) hot++;
          if (data[i + 2] > data[i] + 60) cold++;
        }
        return { hot, cold };
      });
    expect(colours.hot).toBeGreaterThan(0);
    expect(colours.cold).toBeGreaterThan(0);

    await model(page).getByRole("button", { name: "Reset" }).click();
    expect(errors).toEqual([]);
  });

  test("under reduced motion it computes the steady state without animating", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await gotoReady(page, "ch2/");
    await expect(model(page).getByRole("button", { name: /Pause|Play/ })).toHaveCount(0);
    await expect(readouts(page).nth(0)).toHaveText("Conduction", { timeout: 20_000 });
  });
});

test.describe("Ch 4 cycling model", () => {
  const model = (page: Page) => page.getByRole("region", { name: "Live model: Cycling box model" });
  const readouts = (page: Page) => model(page).locator(".readouts b");
  const share = async (page: Page, i: number) =>
    parseFloat((await readouts(page).nth(i).textContent()) ?? "NaN");

  test("settles at the steady state; without decomposers throughput stops; Reset restores it", async ({
    page,
  }) => {
    const errors = collectErrors(page);
    await gotoReady(page, "ch4/");
    await expect(model(page).getByLabel(/Decomposition rate/)).toHaveValue("0.3");
    // Steady state for u = 3, m = 0.3, d = 0.3: N = 10%, B = D = 45%, throughput 0.135.
    await expect(readouts(page).nth(1)).toHaveText("10%", { timeout: 20_000 });
    await expect(readouts(page).nth(2)).toHaveText("45%");
    await expect(readouts(page).nth(3)).toHaveText("45%");
    await expect(readouts(page).nth(0)).toHaveText("0.135");

    await model(page).getByRole("button", { name: "Remove decomposers" }).click();
    await expect(model(page).getByLabel(/Decomposition rate/)).toHaveValue("0");
    await expect.poll(() => share(page, 0), { timeout: 30_000 }).toBeLessThan(0.002);
    await expect.poll(() => share(page, 3), { timeout: 30_000 }).toBeGreaterThan(95);

    await model(page).getByRole("button", { name: "Reset" }).click();
    await expect(model(page).getByLabel(/Decomposition rate/)).toHaveValue("0.3");
    await expect(readouts(page).nth(0)).toHaveText("0.135", { timeout: 20_000 });
    expect(errors).toEqual([]);
  });

  test("under reduced motion it shows where the run settles, without a Pause button", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await gotoReady(page, "ch4/");
    await expect(model(page).getByRole("button", { name: /Pause|Play/ })).toHaveCount(0);
    await expect(readouts(page).nth(1)).toHaveText("10%");
    await model(page).getByRole("button", { name: "Remove decomposers" }).click();
    await expect.poll(() => share(page, 0)).toBeLessThan(0.002);
  });
});

test.describe("Ch 6 heat-engine model", () => {
  const model = (page: Page) =>
    page.getByRole("region", { name: "Live model: Two-box heat engine" });
  const readouts = (page: Page) => model(page).locator(".readouts b");
  const power = async (page: Page) =>
    parseFloat((await readouts(page).nth(0).textContent()) ?? "NaN");

  test("power peaks near 0.53 R and vanishes at both ends", async ({ page }) => {
    const errors = collectErrors(page);
    await gotoReady(page, "ch6/");
    const slider = model(page).getByLabel(/Heat flux/);
    await expect(slider).toHaveValue("48");
    await expect(readouts(page).nth(4)).toHaveText("≈ 0.53 R");

    await slider.fill("126"); // 0.53 R with R = 240 W m⁻²
    const peak = await power(page);
    expect(peak).toBeCloseTo(12.7, 1);
    for (const j of ["100", "150"]) {
      await slider.fill(j);
      expect(await power(page)).toBeLessThan(peak);
    }
    for (const j of ["0", "240"]) {
      await slider.fill(j);
      await expect(readouts(page).nth(0)).toHaveText("0.0 W m⁻²");
    }
    await expect(
      model(page)
        .getByText(/maximum power/)
        .first(),
    ).toBeVisible();
    expect(errors).toEqual([]);
  });
});

test.describe("Ch 3 replicator arena", () => {
  const model = (page: Page) => page.getByRole("region", { name: "Live model: Replicator arena" });
  const arena = (page: Page) => model(page).locator("[data-generation]");
  const meanR = async (page: Page) => Number(await arena(page).getAttribute("data-mean-r"));
  const generation = async (page: Page) =>
    Number(await arena(page).getAttribute("data-generation"));

  test("selection moves a thrifty population towards maximum power; Pause and Reset work", async ({
    page,
  }) => {
    const errors = collectErrors(page);
    await gotoReady(page, "ch3/");
    await expect(model(page).getByLabel(/Starting uptake rate/)).toHaveValue("0.1");
    await expect(model(page).locator(".readouts b").nth(0)).toHaveText("0");
    expect(await meanR(page)).toBeCloseTo(0.1, 1);

    await model(page).getByRole("button", { name: "Run selection" }).click();
    await expect.poll(() => meanR(page), { timeout: 30_000 }).toBeGreaterThan(0.35);
    expect(await generation(page)).toBeGreaterThan(10);

    await model(page).getByRole("button", { name: "Pause" }).click();
    const paused = await generation(page);
    await page.waitForTimeout(500);
    expect(await generation(page)).toBe(paused);

    await model(page).getByRole("button", { name: "Reset" }).click();
    await expect(model(page).locator(".readouts b").nth(0)).toHaveText("0");
    expect(await meanR(page)).toBeCloseTo(0.1, 1);
    expect(errors).toEqual([]);
  });

  test("a wasteful start also moves towards r = 0.5", async ({ page }) => {
    await gotoReady(page, "ch3/");
    await model(page)
      .getByLabel(/Starting uptake rate/)
      .fill("0.9");
    expect(await meanR(page)).toBeCloseTo(0.9, 1);
    await model(page).getByRole("button", { name: "Run selection" }).click();
    await expect.poll(() => meanR(page), { timeout: 30_000 }).toBeLessThan(0.65);
  });

  test("under reduced motion, 'Run 50 generations' advances at once", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await gotoReady(page, "ch3/");
    await model(page).getByRole("button", { name: "Run 50 generations" }).click();
    await expect(model(page).locator(".readouts b").nth(0)).toHaveText("50");
    expect(await meanR(page)).toBeGreaterThan(0.2);
  });
});

test.describe("Ch 5 food chain", () => {
  const model = (page: Page) => page.getByRole("region", { name: "Live model: Food-web Sankey" });
  const readouts = (page: Page) => model(page).locator(".readouts b");

  test("transfer efficiency sets how many levels get at least one unit", async ({ page }) => {
    const errors = collectErrors(page);
    await gotoReady(page, "ch5/");
    const slider = model(page).getByLabel(/Transfer efficiency/);
    await expect(slider).toHaveValue("10");
    await expect(readouts(page).nth(0)).toHaveText("1.00 units");
    await expect(readouts(page).nth(1)).toHaveText("4 of 4");
    await expect(readouts(page).nth(2)).toHaveText("90%");

    await slider.fill("5");
    await expect(readouts(page).nth(0)).toHaveText("0.13 units");
    await expect(readouts(page).nth(1)).toHaveText("3 of 4");
    await expect(model(page).getByText("below 1 unit").first()).toBeVisible();

    await slider.fill("25");
    await expect(readouts(page).nth(0)).toHaveText("16 units");
    await expect(readouts(page).nth(1)).toHaveText("4 of 4");
    expect(errors).toEqual([]);
  });
});

test.describe("Ch 7 succession model", () => {
  const model = (page: Page) =>
    page.getByRole("region", { name: "Live model: Succession and climate" });
  const readouts = (page: Page) => model(page).locator(".readouts b");
  const attr = async (page: Page, name: string) =>
    Number(await model(page).locator("[data-t]").getAttribute(name));

  test("defaults, clearing and full regrowth", async ({ page }) => {
    const errors = collectErrors(page);
    await gotoReady(page, "ch7/");
    const slider = model(page).getByLabel(/Years since clearing/);
    await expect(slider).toHaveValue("40");
    // t = 40 yr: captured 1 − e^(−40/15) ≈ 93%; stored ≈ 10%; ET ≈ 52%; cooling ≈ 18 °C.
    await expect(readouts(page).nth(0)).toHaveText("93%");
    await expect(readouts(page).nth(1)).toHaveText("10%");
    await expect(readouts(page).nth(2)).toHaveText("52%");
    await expect(readouts(page).nth(3)).toHaveText("18 °C");

    await model(page).getByRole("button", { name: "Clear the forest" }).click();
    await expect(slider).toHaveValue("0");
    await expect(readouts(page).nth(2)).toHaveText("2%");
    await expect(readouts(page).nth(3)).toHaveText("0.0 °C");

    // Captured passes 90% long before stored does.
    await slider.fill("35");
    expect(await attr(page, "data-captured")).toBeGreaterThan(0.9);
    expect(await attr(page, "data-stored")).toBeLessThan(0.1);

    await slider.fill("400");
    await expect(readouts(page).nth(2)).toHaveText("70%");
    await expect(readouts(page).nth(1)).toHaveText("100%");
    expect(errors).toEqual([]);
  });

  test("Let it regrow plays towards 400 years; Pause stops it", async ({ page }) => {
    await gotoReady(page, "ch7/");
    await model(page).getByRole("button", { name: "Clear the forest" }).click();
    await model(page).getByRole("button", { name: "Let it regrow" }).click();
    await expect.poll(() => attr(page, "data-t"), { timeout: 10_000 }).toBeGreaterThan(50);
    await model(page).getByRole("button", { name: "Pause" }).click();
    const t = await attr(page, "data-t");
    await page.waitForTimeout(400);
    expect(await attr(page, "data-t")).toBe(t);
  });

  test("under reduced motion, Let it regrow jumps to 400 years", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await gotoReady(page, "ch7/");
    await model(page).getByRole("button", { name: "Clear the forest" }).click();
    await model(page).getByRole("button", { name: "Let it regrow" }).click();
    await expect(model(page).getByLabel(/Years since clearing/)).toHaveValue("400");
    await expect(model(page).getByRole("button", { name: "Pause" })).toHaveCount(0);
  });
});

test.describe("Ch 8 debates explorer", () => {
  const model = (page: Page) => page.getByRole("region", { name: "Live model: Debates explorer" });
  const list = (page: Page) =>
    model(page).getByRole("list", { name: "Principles" }).getByRole("button");

  test("citations stay well formed when a filter changes the principle shown", async ({ page }) => {
    await gotoReady(page, "ch8/");
    await model(page).getByRole("button", { name: "Physics framing" }).click();
    await expect(model(page).locator("[data-principle]")).toHaveAttribute(
      "data-principle",
      "max-entropy-production",
    );
    await expect(model(page).locator(".cites").first()).toHaveText(
      "(Kleidon 2023 §1; Nielsen et al. 2020 Table 1)",
    );
    for (const text of await model(page).locator(".cites").allTextContents()) {
      expect(text).toMatch(/^\([^;]/);
      expect(text).not.toMatch(/;\s*;|;\s*\)$/);
    }
  });

  test("lists six principles, filters by framing and shows claim, evidence and objection", async ({
    page,
  }) => {
    const errors = collectErrors(page);
    await gotoReady(page, "ch8/");
    await expect(list(page)).toHaveCount(6);

    await model(page).getByRole("button", { name: "Physics framing" }).click();
    await expect(list(page)).toHaveCount(3);
    await expect(list(page).filter({ hasText: "Maximum entropy production" })).toHaveCount(1);
    await expect(list(page).filter({ hasText: "Maximum exergy storage" })).toHaveCount(0);

    await model(page).getByRole("button", { name: "Ecology framing" }).click();
    await expect(list(page)).toHaveCount(3);
    await model(page).getByRole("button", { name: "All", exact: true }).click();
    await expect(list(page)).toHaveCount(6);

    await list(page).filter({ hasText: "Maximum power" }).click();
    const card = model(page).locator("[data-principle]");
    await expect(card).toHaveAttribute("data-principle", "max-power");
    await expect(card.getByRole("heading", { name: "Maximum power" })).toBeVisible();
    for (const label of ["Claim", "Evidence", "Main objection", "Where it fits"]) {
      await expect(card.getByText(label, { exact: true })).toBeVisible();
    }
    await expect(card.locator("cite").first()).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("a principle can be chosen with the keyboard", async ({ page }) => {
    await gotoReady(page, "ch8/");
    const asc = list(page).filter({ hasText: "Ascendency" });
    await asc.focus();
    await page.keyboard.press("Enter");
    await expect(model(page).locator("[data-principle]")).toHaveAttribute(
      "data-principle",
      "ascendency",
    );
  });
});
