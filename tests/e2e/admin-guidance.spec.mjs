// Admin dashboard → Guidance: the app's Getting started guide switches (on/off asks first, each behaviour),
// how it's used, and whether it helped (saw vs didn't, before/after). The worker is faked.
import { test, expect } from "./fixtures.mjs";

const WORKER = "https://damp-bread-e0f9.kevin-woodley.workers.dev";
const s = (accounts, started, completed, sent, returning) => {
  const r = n => accounts ? Math.round(n / accounts * 1000) / 10 : null;
  return { accounts, started, completed, sent, returning, rates: { started: r(started), completed: r(completed), sent: r(sent), returning: r(returning) } };
};
const OFF = { days: 30, config: { enabled: false, triggers: { returned_without_estimate: true, idle_on_start: true, estimate_no_room: true, ready_to_send: true }, enabled_at: null },
  guide: { events: 0, shown_to: 0, by_status: {}, shown_by_trigger: {}, steps_done: {} },
  comparison: { saw_guide: s(0, 0, 0, 0, 0), did_not: s(28, 10, 8, 4, 3) }, before_after: null };
const ON = { ...OFF, config: { ...OFF.config, enabled: true, enabled_at: "2026-12-10T09:00:00Z", triggers: { ...OFF.config.triggers, ready_to_send: false } },
  guide: { events: 9, shown_to: 4, by_status: { shown: 4, show_me: 3, dismissed: 1, "<img>": 1 }, shown_by_trigger: { idle_on_start: 3, estimate_no_room: 1 }, steps_done: { 1: 2, 2: 1 } },
  comparison: { saw_guide: s(4, 3, 2, 1, 1), did_not: s(24, 7, 6, 3, 2) },
  before_after: { switched_on: "2026-12-10T09:00:00Z", days_each: 5, before: s(6, 2, 1, 0, 1), after: s(7, 4, 3, 2, 1) } };

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem("tileiq_admin_session", "test-session"));
});
async function openGuidance(page, state, posts) {
  await page.route(url => url.href.startsWith(WORKER), route => {
    const req = route.request(), u = new URL(req.url());
    if (u.pathname === "/api/admin/guidance" && req.method() === "POST") {
      posts.push({ ...req.postDataJSON(), session: req.headers()["x-admin-session"] });
      return route.fulfill({ json: { ok: true } });
    }
    if (u.pathname === "/api/admin/guidance") return route.fulfill({ json: state() });
    return route.fulfill({ json: [] });
  });
  await page.goto("/admin/");
  const menu = page.locator(".mobile-menu-btn");
  if (await menu.isVisible()) await menu.click();
  await page.locator("#nav-guidance").click();
  await expect(page.locator("#page-guidance")).toBeVisible();
}

test("off: says nobody sees it; switching on asks first, then sends it with the session", async ({ page }) => {
  const posts = []; let data = OFF;
  await openGuidance(page, () => data, posts);
  await expect(page.locator("#gd-state")).toContainText("Off");
  await expect(page.locator("#gd-before-after")).toContainText("start once it is switched on");
  page.once("dialog", d => d.dismiss());
  await page.click("#gd-toggle");
  expect(posts).toEqual([]);
  data = ON;
  page.once("dialog", d => d.accept());
  await page.click("#gd-toggle");
  await expect(page.locator("#gd-state")).toContainText("On");
  expect(posts).toEqual([{ enabled: true, session: "test-session" }]);
});

test("each behaviour has its own switch, saved straight away; switching off doesn't ask", async ({ page }) => {
  const posts = [];
  await openGuidance(page, () => ON, posts);
  await expect(page.locator('[data-trigger="ready_to_send"]')).not.toBeChecked();
  await expect(page.locator('[data-trigger="idle_on_start"]')).toBeChecked();
  await expect(page.locator("#gd-switches")).toContainText("shown 3× in this period");
  await page.locator('[data-trigger="idle_on_start"]').uncheck();
  await expect.poll(() => posts.length).toBe(1);
  expect(posts[0]).toEqual({ triggers: { idle_on_start: false }, session: "test-session" });
  await page.click("#gd-toggle");                                     // Switch off: no question
  await expect.poll(() => posts.length).toBe(2);
  expect(posts[1].enabled).toBe(false);
});

test("how it's used and whether it helped: counts, saw vs didn't, before and after", async ({ page }) => {
  await openGuidance(page, () => ON, []);
  await expect(page.locator("#gd-usage")).toContainText("Shown to 4 tilers");
  await expect(page.locator("#gd-usage")).toContainText('"Show me" tapped');
  await expect(page.locator("#gd-usage")).toContainText("<img>");                 // unknown names shown as text
  await expect(page.locator("#gd-usage img")).toHaveCount(0);
  await expect(page.locator("#gd-usage")).toContainText("step 1: 2 · step 2: 1");
  await expect(page.locator("#gd-compare")).toContainText("Saw the guide");
  await expect(page.locator("#gd-compare")).toContainText("1 (25%)");
  await expect(page.locator("#gd-before-after")).toContainText("Before");
  await expect(page.locator("#gd-before-after")).toContainText("2 (28.6%)");
});

test("if the worker isn't ready it says what to check", async ({ page }) => {
  await page.route(url => url.href.startsWith(WORKER), route =>
    new URL(route.request().url()).pathname === "/api/admin/guidance" ? route.fulfill({ status: 502, json: { error: "x" } }) : route.fulfill({ json: [] }));
  await page.goto("/admin/");
  const menu = page.locator(".mobile-menu-btn");
  if (await menu.isVisible()) await menu.click();
  await page.locator("#nav-guidance").click();
  await expect(page.locator("#gd-body")).toContainText("sql/2026-12-guidance.sql");
});

test("store trial and paid are shown when the worker checked them, with help asked from the guide", async ({ page }) => {
  const withSubs = sx => ({ ...sx, rates: { ...sx.rates } });
  const saw = { ...s(4, 3, 2, 1, 1), store_trial: 2, paid: 1 }; saw.rates.store_trial = 50; saw.rates.paid = 25;
  const didnt = { ...s(24, 7, 6, 3, 2), store_trial: 3, paid: 1 }; didnt.rates.store_trial = 12.5; didnt.rates.paid = 4.2;
  const data = { ...ON, subscriptions: true, guide: { ...ON.guide, asked_help: 2, by_status: { ...ON.guide.by_status, help_opened: 2 } },
    comparison: { saw_guide: withSubs(saw), did_not: withSubs(didnt) } };
  await openGuidance(page, () => data, []);
  const cmp = page.locator("#gd-compare");
  await expect(cmp).toContainText("Store trial");
  await expect(cmp).toContainText("Paid");
  await expect(cmp.locator("tr").nth(1)).toContainText("1 (25%)");
  await expect(cmp).toContainText("the goal is tilers who go on to pay");
  await expect(page.locator("#gd-usage")).toContainText("2 asked TileIQ for help from it");
  await expect(page.locator("#gd-usage")).toContainText('"Ask TileIQ" from the guide');
});

test("without subscription figures it says why, and the table doesn't pretend", async ({ page }) => {
  await openGuidance(page, () => ({ ...ON, subscriptions: false }), []);
  await expect(page.locator("#gd-compare th", { hasText: "Store trial" })).toHaveCount(0);
  await expect(page.locator("#gd-compare")).toContainText("Store trial and paid aren't shown");
});

test("more items: four switches, off by default, each saved on its own, with their figures", async ({ page }) => {
  const posts = [];
  const data = { ...ON, config: { ...ON.config, triggers: { ...ON.config.triggers, business_details: false, prices: true, after_accepted: false, free_days_end: false } },
    tips: { prices: { shown_to: 3, acted: 2, done: 1, later: 0, closed: 1 } } };
  await openGuidance(page, () => data, posts);
  const tips = page.locator('#gd-switches input[data-tip]');
  await expect(tips).toHaveCount(4);
  await expect(page.locator('input[data-tip="business_details"]')).not.toBeChecked();
  await expect(page.locator('input[data-tip="prices"]')).toBeChecked();
  await expect(page.locator('#gd-switches')).toContainText("shown to 3, acted on by 2, done by 1");
  await page.locator('input[data-tip="free_days_end"]').check();
  await expect.poll(() => posts.length).toBe(1);
  expect(posts[0].triggers).toEqual({ free_days_end: true });
});
