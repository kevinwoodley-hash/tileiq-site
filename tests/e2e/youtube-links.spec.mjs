// The homepage hero's "Watch TileIQ in action" button goes to the TileIQ YouTube Shorts page in a
// new tab, shows on desktop and mobile, and is counted by the existing YouTube click tracking
// (tileiq_youtube_click, analytics.js) only with consent.
import { test, expect } from "./fixtures.mjs";

const SHORTS = "https://www.youtube.com/@tile-iq/shorts";
const hero = page => page.locator("section.hero .hero-cta");

test("homepage hero has a visible Watch TileIQ in action button", async ({ page }) => {
  await page.goto("/");
  const btn = hero(page).getByRole("link", { name: "Watch TileIQ in action" });
  await expect(btn).toBeVisible();
  await expect(btn).toHaveAttribute("href", SHORTS);
  await expect(btn).toHaveAttribute("target", "_blank");
  await expect(btn).toHaveAttribute("rel", /noopener/);
  await expect(hero(page).getByRole("link", { name: /Try TileIQ Free Online/ })).toBeVisible();
  await expect(hero(page).getByRole("link", { name: "Book a Demo" })).toBeVisible();
});

test("there is one YouTube icon in the footer", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("footer").getByRole("link", { name: "TileIQ on YouTube" })).toHaveCount(1);
});

test.describe("with analytics accepted", () => {
  test.use({ freshVisitor: true });
  test("a click is counted once", async ({ page, context }) => {
    await page.addInitScript(() => { try { localStorage.setItem("tileiq-analytics-consent", "granted"); } catch (e) {} });
    await page.goto("/");
    const popup = context.waitForEvent("page");
    await hero(page).getByRole("link", { name: "Watch TileIQ in action" }).click();
    await (await popup).close();
    const events = await page.evaluate(() => window.dataLayer.filter(a => a[0] === "event" && /youtube/.test(a[1])).map(a => [a[1], a[2]]));
    expect(events).toHaveLength(1);
    expect(events[0][0]).toBe("tileiq_youtube_click");
    expect(events[0][1]).toMatchObject({ link_url: SHORTS, link_location: "/" });
  });
});

test("no YouTube click event without analytics consent", async ({ page, context }) => {
  await page.goto("/");
  const popup = context.waitForEvent("page");
  await hero(page).getByRole("link", { name: "Watch TileIQ in action" }).click();
  await (await popup).close();
  expect(await page.evaluate(() => (window.dataLayer || []).some(a => /youtube/.test(String(a[1]))))).toBe(false);
});
