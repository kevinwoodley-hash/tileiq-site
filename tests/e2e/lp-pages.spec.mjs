// Every ad landing page under /lp/: one message, one action (the live demo), kept out of search.
// The per-feature pages are built by tools/build_feature_lps.py.
import fs from "node:fs";
import { test, expect } from "./fixtures.mjs";

const lpDir = new URL("../../lp/", import.meta.url);
const SLUGS = fs.readdirSync(lpDir, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name);

test("there's a landing page for each feature", () => {
  for (const s of ["quoting", "admin", "reviews", "social-posts", "full-app", "web-enquiries",
                   "measuring", "invoices", "diary", "portfolio", "money", "customers", "ai-estimates"]) {
    expect(SLUGS, `/lp/${s}/`).toContain(s);
  }
});

for (const slug of SLUGS) {
  const path = `/lp/${slug}/`;
  test.describe(path, () => {
    test("loads cleanly, stays out of search, one headline, says estimate not quote", async ({ page }) => {
      const errors = [];
      page.on("pageerror", e => errors.push(e.message));
      const response = await page.goto(path);
      expect(response.status()).toBe(200);
      await expect(page.locator("h1")).toHaveCount(1);
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex");
      await expect(page.locator('meta[property="og:url"]')).toHaveAttribute("content", `https://tile-iq.com${path}`);
      // The app says "Estimate" now; the pages should too. "Request a quote" is the real button on
      // a tiler's portfolio page, so that one stays; image descriptions aren't page text.
      expect((await page.locator("main").innerText()).replace(/Request a quote/g, "")).not.toMatch(/\bquotes?\b/i);
      // One free offer everywhere: 14 days, matching the ads
      const text = await page.locator("main").innerText();
      expect(text).toContain("14 days");
      expect(text).not.toMatch(/30[- ]day|30 days/i);
      expect(errors).toEqual([]);
    });

    test("every demo button opens the demo, tagged with one page name", async ({ page }) => {
      await page.goto(path);
      const hrefs = await page.locator('a[href*="/app/demo"]').evaluateAll(as => as.map(a => a.getAttribute("href")));
      expect(hrefs.length).toBeGreaterThanOrEqual(4);
      expect(new Set(hrefs).size).toBe(1);
      expect(hrefs[0]).toMatch(/^\/app\/demo\?try=[a-z-]{1,20}$/);   // what /app/demo.html accepts
    });

    test("its screenshots exist", async ({ page, request, isMobile }) => {
      test.skip(isMobile, "desktop is enough for link checks");
      await page.goto(path);
      const srcs = await page.locator("main img").evaluateAll(is => is.map(i => i.getAttribute("src")));
      for (const src of srcs.filter(s => s.startsWith("/"))) {
        const res = await request.get(src);
        expect(res.status(), `${src} should exist`).toBe(200);
      }
    });

    test("on a phone: sticky demo button, nothing runs off the side", async ({ page, isMobile }) => {
      test.skip(!isMobile, "phone layout only");
      await page.goto(path);
      await expect(page.locator(".lp-sticky")).toBeVisible();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow).toBeLessThanOrEqual(1);
    });
  });
}
