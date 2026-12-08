import { test, expect } from "./fixtures.mjs";

test("video guides are discoverable and load players only on request", async ({ page, isMobile }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "See TileIQ in action" })).toBeVisible();
  await expect(page.locator("iframe[src*='youtube']")).toHaveCount(0);
  if (isMobile) await page.locator(".mobile-menu-btn").click();
  await page.locator("#site-nav").getByRole("link", { name: "Video Guides", exact: true }).click();
  await expect(page).toHaveURL(/\/video-guides\/$/);
  await expect(page.locator(".video-preview")).toHaveCount(10);
  await expect(page.locator("iframe[src*='youtube']")).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  await expect(page.getByRole("link", { name: "TileIQ on YouTube" })).toHaveAttribute("href", "https://www.youtube.com/@tile-iq/shorts");
  await page.evaluate(() => { window.videoTestEvents = []; window.gtag = (...args) => window.videoTestEvents.push(args); });
  await page.getByRole("link", { name: "Play Wall estimates" }).click();
  await expect(page.locator("iframe.video-frame")).toHaveAttribute("src", /youtube-nocookie.com\/embed\/trr40QWQClw/);
  expect(await page.evaluate(() => window.videoTestEvents.some(e => e[1] === "tileiq_video_play_request" && e[2].video_id === "trr40QWQClw"))).toBeTruthy();
  await page.getByRole("link", { name: "View our YouTube channel" }).first().evaluate(a => { a.addEventListener("click", e => e.preventDefault()); a.click(); });
  expect(await page.evaluate(() => window.videoTestEvents.some(e => e[1] === "tileiq_youtube_click"))).toBeTruthy();
});
