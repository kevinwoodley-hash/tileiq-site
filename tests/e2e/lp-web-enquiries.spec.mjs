// /lp/web-enquiries/: the landing page for the web-enquiry Facebook/Instagram video ad.
import { test, expect } from "./fixtures.mjs";

const PATH = "/lp/web-enquiries/";

test("loads cleanly, stays out of search and has one headline", async ({ page }) => {
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  const response = await page.goto(PATH);
  expect(response.status()).toBe(200);
  await expect(page.locator("h1")).toHaveCount(1);
  await expect(page.locator("h1")).toContainText("Customers enquire online");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex");
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", "https://tile-iq.com/lp/web-enquiries/img/og.jpg");
  expect(errors).toEqual([]);
});

test("every demo button opens the demo tagged as this page", async ({ page }) => {
  await page.goto(PATH);
  const demo = page.locator('a[href*="/app/demo"]');
  expect(await demo.count()).toBeGreaterThanOrEqual(4);
  for (const href of await demo.evaluateAll(as => as.map(a => a.getAttribute("href")))) {
    expect(href).toBe("/app/demo?try=enquiries");
  }
});

test("its screenshots, video, poster and share image exist", async ({ page, request }) => {
  await page.goto(PATH);
  const srcs = await page.evaluate(() => [
    ...[...document.querySelectorAll("main img")].map(i => i.getAttribute("src")),
    document.querySelector("video").getAttribute("src"),
    document.querySelector("video").getAttribute("poster"),
    "/lp/web-enquiries/img/og.jpg",
  ]);
  for (const src of srcs.filter(s => s.startsWith("/"))) {
    const res = await request.get(src);
    expect(res.status(), `${src} should exist`).toBe(200);
  }
});

test("the video doesn't download until it's played", async ({ page }) => {
  await page.goto(PATH);
  await expect(page.locator("video")).toHaveAttribute("preload", "none");
  await expect(page.locator("video")).toHaveAttribute("playsinline", "");
});

test.describe("on a phone", () => {
  test.skip(({ isMobile }) => !isMobile, "phone layout only");

  test("shows the sticky demo button and nothing runs off the side", async ({ page }) => {
    await page.goto(PATH);
    await expect(page.locator(".lp-sticky")).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  });
});
