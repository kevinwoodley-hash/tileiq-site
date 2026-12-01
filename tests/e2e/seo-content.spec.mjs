import { test, expect } from "./fixtures.mjs";

// SEO Phase 1: the adhesive guide is linked from the main content of related pages (not only the
// footer), the estimating page carries its keyword and structured data, and existing URLs,
// calculators and the online demo are unchanged.
test.describe("SEO content", () => {
  test.skip(({ isMobile }) => isMobile, "desktop is enough for markup checks");

  const bodyLinkers = [
    "/tiling-material-calculator/", "/floor-tiling-calculator/", "/wall-tiling-calculator/",
    "/guides/how-to-quote-bathroom-tiling/", "/guides/how-to-quote-a-kitchen-floor/",
    "/guides/how-to-price-large-format-porcelain-tiling/", "/guides/tile-wastage-and-materials/",
    "/tiling-estimating-software/",
  ];
  for (const path of bodyLinkers) {
    test(`${path} links to the adhesive guide from its main content`, async ({ page }) => {
      await page.goto(path);
      await expect(page.locator('main a[href="/guides/tile-adhesive-coverage/"]').first()).toBeAttached();
    });
  }

  test("footer links to the adhesive guide", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator('footer a[href="/guides/tile-adhesive-coverage/"]')).toHaveCount(1);
  });

  test("adhesive guide keeps its URL and canonical, and links to the calculators", async ({ page }) => {
    await page.goto("/guides/tile-adhesive-coverage/");
    await expect(page).toHaveTitle("How Much Tile Adhesive Do I Need? Per m² and Per 20kg Bag");
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://tile-iq.com/guides/tile-adhesive-coverage/");
    for (const href of ["/tiling-material-calculator/", "/floor-tiling-calculator/", "/wall-tiling-calculator/"]) {
      await expect(page.locator(`main a[href="${href}"]`).first()).toBeAttached();
    }
    await expect(page.locator('a[href^="/app/demo"]').first()).toBeAttached();
  });

  test("main tile calculator keeps its SEO title", async ({ page }) => {
    await page.goto("/tiling-material-calculator/");
    await expect(page).toHaveTitle("Tile Calculator UK – How Many Tiles Do I Need? | TileIQ");
  });

  test("estimating page has the keyword in its H1 and valid SoftwareApplication data", async ({ page }) => {
    await page.goto("/tiling-estimating-software/");
    await expect(page.locator("h1")).toContainText("Tiling estimating software");
    const desc = await page.locator('meta[name="description"]').getAttribute("content");
    expect(desc.length).toBeLessThanOrEqual(160);
    const ld = JSON.parse(await page.locator('script[type="application/ld+json"]').first().textContent());
    const app = ld["@graph"].find(x => x["@type"] === "SoftwareApplication");
    expect(app).toBeTruthy();
    expect(app.offers.map(o => o.price)).toEqual(["0", "9.99", "79.99"]);
    expect(app.aggregateRating).toBeUndefined();   // no reviews yet: never claim a rating
  });

  test("the labour calculator is for tilers and sends homeowners to the rates guide", async ({ page }) => {
    await page.goto("/tiling-labour-cost-calculator/");
    await expect(page).toHaveTitle("Tiling Labour Calculator for Tilers: Price a Job | TileIQ");
    await expect(page.locator("h1")).toHaveText("Tiling labour calculator for tilers");
    await expect(page.locator('.calc-intro a[href="/guides/tiling-labour-rates-uk/"]')).toHaveText("how much a tiler charges");
    await page.goto("/tiling-day-rate-calculator/");
    await expect(page.locator('.calc-intro a[href="/guides/tiling-labour-rates-uk/"]')).toBeAttached();
  });

  test("the rates guide answers per m², per day and per hour, with sourced figures only", async ({ page }) => {
    await page.goto("/guides/tiling-labour-rates-uk/");
    await expect(page).toHaveTitle("How Much Does a Tiler Charge? Per m², Day & Hour (UK 2026)");
    for (const q of ["per hour?", "per day?", "per m²?"]) {
      await expect(page.locator("h3", { hasText: q })).toHaveCount(1);
    }
    // figures that the cited sources no longer support must not come back
    const text = await page.locator("main").innerText();
    for (const gone of ["£20–£50", "£18–£35", "£60–£95", "£80–£130", "by region and tile type"]) expect(text).not.toContain(gone);
  });

  test("no page calls the labour calculator a 'labour cost calculator'", async ({ page }) => {
    for (const path of ["/", "/guides/tiling-labour-rates-uk/", "/tiling-material-calculator/", "/features"]) {
      await page.goto(path);
      const names = await page.locator('a[href="/tiling-labour-cost-calculator/"]').allTextContents();
      expect(names.join(" | ").toLowerCase()).not.toContain("labour cost calculator");
    }
  });

  test("every JSON-LD block on the changed pages parses", async ({ page }) => {
    for (const path of ["/guides/tile-adhesive-coverage/", "/tiling-estimating-software/", "/tiling-material-calculator/"]) {
      await page.goto(path);
      for (const s of await page.locator('script[type="application/ld+json"]').allTextContents()) JSON.parse(s);
    }
  });
});

// SEO Phase 3: grout and CIS calculators are new pages, linked from the menu, footer, guides hub and sitemap.
test.describe("SEO Phase 3 pages", () => {
  test.skip(({ isMobile }) => isMobile, "desktop is enough for markup checks");

  const pages = [
    ["/grout-calculator/", "Grout Calculator UK – How Much Grout Do I Need? | TileIQ"],
    ["/cis-calculator/", "CIS Calculator UK: Work Out Your CIS Deduction | TileIQ"],
  ];
  for (const [path, title] of pages) {
    test(`${path} has its title, canonical, one H1 and calculator + FAQ data`, async ({ page }) => {
      await page.goto(path);
      await expect(page).toHaveTitle(title);
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://tile-iq.com" + path);
      await expect(page.locator("h1")).toHaveCount(1);
      const desc = await page.locator('meta[name="description"]').getAttribute("content");
      expect(desc.length).toBeLessThanOrEqual(160);
      const ld = JSON.parse(await page.locator('script[type="application/ld+json"]').first().textContent());
      const types = ld["@graph"].map(x => x["@type"]);
      expect(types).toEqual(expect.arrayContaining(["BreadcrumbList", "WebApplication", "FAQPage"]));
      const faq = ld["@graph"].find(x => x["@type"] === "FAQPage");
      for (const q of faq.mainEntity) await expect(page.locator("details summary", { hasText: q.name })).toHaveCount(1);
      await expect(page.locator(`header a[href="${path}"]`)).toHaveCount(1);
      await expect(page.locator(`footer a[href="${path}"]`)).toHaveCount(1);
    });
  }

  test("guides hub and sitemap list both new calculators", async ({ page, request }) => {
    await page.goto("/guides/");
    for (const [path] of pages) await expect(page.locator(`main a[href="${path}"]`).first()).toBeAttached();
    const xml = await (await request.get("/sitemap.xml")).text();
    for (const [path] of pages) expect(xml).toContain(`<loc>https://tile-iq.com${path}</loc>`);
  });

  test("grout pages link to the grout calculator from their main content", async ({ page }) => {
    for (const path of ["/tiling-material-calculator/", "/guides/tile-wastage-and-materials/", "/guides/tile-adhesive-coverage/"]) {
      await page.goto(path);
      await expect(page.locator('main a[href="/grout-calculator/"]').first()).toBeAttached();
    }
  });
});

// SEO Phase 4: job management comparison hub and Tradify alternatives guide.
test.describe("SEO Phase 4 pages", () => {
  test.skip(({ isMobile }) => isMobile, "desktop is enough for markup checks");

  const guides = [
    ["/guides/best-job-management-software-uk/", "Best Job Management Software for Tradesmen UK (2026)"],
    ["/guides/tradify-alternatives-for-tilers/", "Tradify Alternatives for Tilers (UK 2026): Prices Compared"],
  ];
  for (const [path, title] of guides) {
    test(`${path} has its title, canonical, Article data, sources and is honest about TileIQ being single-user`, async ({ page }) => {
      await page.goto(path);
      await expect(page).toHaveTitle(title);
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://tile-iq.com" + path);
      await expect(page.locator("h1")).toHaveCount(1);
      const desc = await page.locator('meta[name="description"]').getAttribute("content");
      expect(desc.length).toBeLessThanOrEqual(160);
      const ld = JSON.parse(await page.locator('script[type="application/ld+json"]').first().textContent());
      expect(ld["@graph"].map(x => x["@type"])).toContain("Article");
      await expect(page.locator("#sources")).toBeAttached();
      await expect(page.locator("main")).toContainText("we're not neutral");
      await expect(page.locator("main")).toContainText("single-user");
    });
  }

  test("the hub and alternatives guide link to each other", async ({ page }) => {
    await page.goto(guides[0][0]);
    await expect(page.locator(`main a[href="${guides[1][0]}"]`).first()).toBeAttached();
    await page.goto(guides[1][0]);
    await expect(page.locator(`main a[href="${guides[0][0]}"]`).first()).toBeAttached();
  });

  const linkers = ["/guides/best-apps-for-tilers-uk/", "/guides/tileiq-vs-tradify/", "/guides/tileiq-vs-powered-now/",
    "/guides/tileiq-vs-mucka/", "/guides/tileiq-vs-tilers-mate/", "/software-for-tilers/", "/tiling-job-management/"];
  for (const path of linkers) {
    test(`${path} links to the job management hub from its main content`, async ({ page }) => {
      await page.goto(path);
      await expect(page.locator(`main a[href="${guides[0][0]}"]`).first()).toBeAttached();
    });
  }

  test("guides hub and sitemap list both new guides", async ({ page, request }) => {
    await page.goto("/guides/");
    for (const [path] of guides) await expect(page.locator(`main a[href="${path}"]`).first()).toBeAttached();
    const xml = await (await request.get("/sitemap.xml")).text();
    for (const [path] of guides) expect(xml).toContain(`<loc>https://tile-iq.com${path}</loc>`);
  });
});
