// tile-iq.com/get: one link for ads and posts. Android goes straight to Google Play, iPhone straight to the
// App Store (both tagged with the visit's source, like a tap on a badge), computers see both badges,
// and coming back with Back shows the page instead of bouncing into the store again.
import { test, expect } from "./fixtures.mjs";

const ANDROID = "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36";
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
const AD = "/get/?utm_source=facebook&utm_medium=paid_social&utm_campaign=disto";

// Stand-in store pages, and every beacon to the worker, so nothing leaves the test
async function setup(page) {
  const beacons = [];
  page.on("request", r => { if (r.url().includes("/api/site-visit")) beacons.push(JSON.parse(r.postData() || "{}")); });
  await page.route(/play\.google\.com\/store/, r => r.fulfill({ contentType: "text/html", body: "<title>Play</title>Play" }));
  await page.route(/apps\.apple\.com\//, r => r.fulfill({ contentType: "text/html", body: "<title>App Store</title>App Store" }));
  return beacons;
}

test.describe("tile-iq.com/get", () => {
  test.skip(({ isMobile }) => isMobile, "user agents are set per test");

  test.describe("Android", () => {
    test.use({ userAgent: ANDROID });
    test("goes straight to Google Play with the ad as the install referrer, and counts the store tap", async ({ page }) => {
      const beacons = await setup(page);
      await page.goto(AD);
      await page.waitForURL(/play\.google\.com/);
      const u = new URL(page.url());
      expect(u.searchParams.get("id")).toBe("com.tileiqpro.android");
      const ref = new URLSearchParams(u.searchParams.get("referrer"));
      expect([ref.get("utm_source"), ref.get("utm_medium"), ref.get("utm_campaign")]).toEqual(["facebook", "paid_social", "disto"]);
      await expect.poll(() => beacons.map(b => b.k)).toEqual(expect.arrayContaining(["visit", "store_click"]));
      expect(beacons.find(b => b.k === "store_click")).toMatchObject({ st: "google_play", s: "facebook", m: "paid_social", c: "disto" });
    });

    test("/get stays out of the history, so Back doesn't bounce into the store again", async ({ page }) => {
      await setup(page);
      await page.goto("/");
      await page.goto(AD);
      await page.waitForURL(/play\.google\.com/);
      await page.goBack();
      await expect(page).toHaveURL(/localhost:\d+\/$/);
    });
  });

  test.describe("iPhone", () => {
    test.use({ userAgent: IPHONE });
    test("goes straight to the App Store with the campaign token", async ({ page }) => {
      await setup(page);
      await page.goto(AD);
      await page.waitForURL(/apps\.apple\.com/);
      const u = new URL(page.url());
      expect(u.pathname).toContain("/id6787447373");
      expect([u.searchParams.get("pt"), u.searchParams.get("ct")]).toEqual(["129112372", "facebook_get"]);
    });
  });

  test("a computer sees both badges and the demo link, and stays on the page", async ({ page }) => {
    await setup(page);
    await page.goto(AD);
    await expect(page.getByRole("link", { name: "Get TileIQ on Google Play" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Download TileIQ Pro on the App Store" })).toBeVisible();
    await expect(page.getByRole("link", { name: /free online demo/ })).toHaveAttribute("href", "/app/demo");
    await page.waitForTimeout(300);
    expect(new URL(page.url()).pathname).toBe("/get/");
    await expect(page.locator("meta[name=robots]")).toHaveAttribute("content", /noindex/);
  });

  test.describe("with cookie consent", () => {
    test.use({ userAgent: ANDROID, freshVisitor: true });
    test("the redirect sends app_download_clicked and the Google Ads App store click conversion", async ({ page }) => {
      await setup(page);
      await page.addInitScript(() => {
        localStorage.setItem("tileiq-analytics-consent", "granted");
        localStorage.setItem("tileiq-ads-personalisation", "granted");
        // keep a copy of the dataLayer across the navigation to the store
        const keep = () => { try { sessionStorage.setItem("dl", JSON.stringify((window.dataLayer || []).map(e => (e && typeof e === "object" && "length" in e) ? Array.from(e) : e))); } catch (e) {} };
        addEventListener("pagehide", keep);
      });
      await page.goto(AD);
      await page.waitForURL(/play\.google\.com/);
      await page.goto("/get/?to=both");
      const dl = await page.evaluate(() => JSON.parse(sessionStorage.getItem("dl") || "[]"));
      expect(dl.some(e => Array.isArray(e) && e[0] === "event" && e[1] === "app_download_clicked" && e[2].store === "google_play")).toBe(true);
      expect(dl.some(e => Array.isArray(e) && e[0] === "event" && e[1] === "conversion" && e[2].send_to === "AW-18630996397/ydiVCOGcwcwdEK3j-bNF")).toBe(true);
    });
  });

  test.describe("?to=both", () => {
    test.use({ userAgent: ANDROID });
    test("shows the page on a phone too, for checking it", async ({ page }) => {
      await setup(page);
      await page.goto("/get/?to=both");
      await page.waitForTimeout(300);
      expect(new URL(page.url()).pathname).toBe("/get/");
    });
  });
});
