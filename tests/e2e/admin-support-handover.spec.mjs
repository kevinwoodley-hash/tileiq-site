// Admin dashboard → Support (Phase 5): "Talk to Kevin" conversations from the app and website visitors
// in the same inbox; a visitor's typed name is never run as code; the shared Help chat is folded away;
// a website reply says it's emailed; and Assistant shows the app and website separately. Worker faked.
import { test, expect } from "./fixtures.mjs";

const WORKER = "https://damp-bread-e0f9.kevin-woodley.workers.dev";
const CONVS = [
  { id: "c-web", source: "website", unread_admin: 2, last_message_at: new Date().toISOString(),
    user: { email: "sam@example.com", name: "Sam'); window.__pwned=1; ('<img src=x onerror=window.__pwned=2>", visitor: true },
    last_message: { body: "Does it do CIS?", kind: "handover" } },
  { id: "c-app", source: "app", unread_admin: 0, last_message_at: new Date().toISOString(),
    user: { email: "tiler@example.com", name: "Bob" }, last_message: { body: "Hi", kind: "message" } },
];
const THREAD = { conversation: { id: "c-web", source: "website" }, user: CONVS[0].user, messages: [
  { id: "m1", sender: "user", kind: "transcript", body: "Help chat (/pricing.html):\n\nThem: Is it free?", created_at: new Date().toISOString() },
  { id: "m2", sender: "user", kind: "handover", body: "Does it do CIS?", created_at: new Date().toISOString() } ] };

test.beforeEach(async ({ page }) => {
  watching = false; online = false; statusPosts = []; savedHours = null;
  await page.addInitScript(() => sessionStorage.setItem("tileiq_admin_session", "test-session"));
});
let watching = false, online = false, statusPosts = [], savedHours = null;
async function open(page, { reply = { ok: true, emailed: true }, replyStatus = 200 } = {}) {
  const posts = [];
  await page.route(url => url.href.startsWith(WORKER), route => {
    const req = route.request(), u = new URL(req.url());
    if (u.pathname === "/api/admin/conversations") return route.fulfill({ json: CONVS });
    if (u.pathname === "/api/admin/conversation") return route.fulfill({ json: { ...THREAD, watching } });
    if (u.pathname === "/api/admin/support/status") {
      if (req.method() === "POST") { const b = req.postDataJSON(); if ("online" in b) online = b.online; if (b.hours) savedHours = b; statusPosts.push(b); }
      const hours = savedHours?.hours || Object.fromEntries(["mon","tue","wed","thu","fri","sat","sun"].map(d => [d, { on: false, from: "09:00", to: "17:00" }]));
      const base = { hours, hours_enabled: !!savedHours?.hours_enabled };
      return route.fulfill({ json: online ? { ...base, online: true, why: "switch", until: new Date(Date.now() + 3 * 3600e3).toISOString() }
        : { ...base, online: false, until: null, why: "off", next: savedHours?.hours_enabled ? "Monday at 6pm" : null } });
    }
    if (u.pathname === "/api/admin/reply") { posts.push(req.postDataJSON()); return route.fulfill({ status: replyStatus, json: reply }); }
    if (u.pathname === "/api/admin/assistant") return route.fulfill({ json: { config: { enabled: true }, spend: [], feedback: [], kb: "x", keys: {},
      counted_by_surface: true, surfaces: { app: { answered: 7, failed: 1, up: 2, down: 1 }, website: { answered: 3, failed: 0, up: 1, down: 0 } } } });
    return route.fulfill({ json: [] });
  });
  await page.goto("/admin/");
  return posts;
}
async function nav(page, id) {
  const menu = page.locator(".mobile-menu-btn");
  if (await menu.isVisible()) await menu.click();
  await page.locator(id).click();
}

test("website and Talk to Kevin conversations are marked; a visitor's name stays text", async ({ page }) => {
  await open(page);
  await nav(page, "#nav-support");
  const web = page.locator('.conv-item[data-conv="c-web"]');
  await expect(web).toContainText("Website · email");
  await expect(page.locator('.conv-item[data-conv="c-app"] .conv-tag')).toHaveCount(0);
  await web.click();
  await expect(page.locator(".thread-name")).toContainText("window.__pwned=1");
  expect(await page.evaluate(() => window.__pwned)).toBeUndefined();
  await expect(page.locator("#thread-msgs details summary")).toContainText("Their Help chat");
  await expect(page.locator("#thread-msgs")).toContainText("Talk to Kevin ·");
  await expect(page.locator("#send-btn")).toHaveText("Send");
  await expect(page.locator("#thread-input-note")).toContainText("emailed to sam@example.com");
  await expect(page.locator("#thread-watching")).toContainText("Left the chat");
});

test("a website reply says it was emailed; a failed email says nothing was saved", async ({ page }) => {
  const posts = await open(page);
  await nav(page, "#nav-support");
  await page.locator('.conv-item[data-conv="c-web"]').click();
  await page.fill("#reply-input", "Yes it does.");
  await page.click("#send-btn");
  await expect(page.locator("body")).toContainText("Reply emailed");
  expect(posts).toEqual([{ conversation_id: "c-web", body: "Yes it does." }]);
});

test("a failed email reply is reported", async ({ page }) => {
  await open(page, { replyStatus: 502, reply: { error: "x" } });
  await nav(page, "#nav-support");
  await page.locator('.conv-item[data-conv="c-web"]').click();
  await page.fill("#reply-input", "Yes");
  await page.click("#send-btn");
  await expect(page.locator("body")).toContainText("Nothing was saved");
});

test("Assistant shows app Help and the website chat separately", async ({ page }) => {
  await open(page);
  await nav(page, "#nav-assistant");
  const box = page.locator("#as-surfaces");
  await expect(box).toContainText("App Help");
  await expect(box).toContainText("7");
  await expect(box).toContainText("1 errors");
  await expect(box).toContainText("Website chat");
  await expect(box).toContainText("👍 1 · 👎 0");
});

test("the online switch turns live chat on and off", async ({ page }) => {
  await open(page);
  await nav(page, "#nav-support");
  const toggle = page.locator("#kevin-online-toggle");
  await expect(toggle).not.toBeChecked();
  await toggle.check();
  await expect(page.locator("#kevin-online-note")).toContainText("On until");
  expect(statusPosts).toEqual([{ online: true }]);
  await toggle.uncheck();
  await expect(page.locator("#kevin-online-note")).toContainText("Off");
  expect(statusPosts[1]).toEqual({ online: false });
});

test("a visitor in the chat now is shown, and the reply goes to their chat", async ({ page }) => {
  watching = true;
  const posts = await open(page, { reply: { ok: true, live: true } });
  await nav(page, "#nav-support");
  await page.locator('.conv-item[data-conv="c-web"]').click();
  await expect(page.locator("#thread-watching")).toContainText("In the chat now");
  await expect(page.locator("#thread-input-note")).toContainText("shows there straight away");
  await page.fill("#reply-input", "Hi Sam");
  await page.click("#send-btn");
  await expect(page.locator("body")).toContainText("shown in their chat");
  expect(posts).toHaveLength(1);
});

test("the open thread updates by itself when a new message comes in", async ({ page }) => {
  await page.clock.install();
  await open(page);
  await nav(page, "#nav-support");
  await page.locator('.conv-item[data-conv="c-web"]').click();
  await expect(page.locator("#thread-msgs")).toContainText("Does it do CIS?");
  THREAD.messages.push({ id: "m3", sender: "user", kind: "message", body: "Are you there?", created_at: new Date().toISOString() });
  await page.clock.runFor(6000);
  await expect(page.locator("#thread-msgs")).toContainText("Are you there?");
  THREAD.messages.pop();
});

test("set hours: Monday to Sunday, checked, saved, and the next time is shown", async ({ page }) => {
  await open(page);
  await nav(page, "#nav-support");
  await page.click("#kevin-hours-btn");
  const rows = page.locator("#kevin-hours-days .kh-row");
  await expect(rows).toHaveCount(7);
  await expect(rows.first()).toContainText("Monday");
  await expect(rows.last()).toContainText("Sunday");
  const mon = page.locator('.kh-row[data-day="mon"]');
  await mon.locator(".kh-on").check();
  await mon.locator(".kh-from").fill("21:00");
  await mon.locator(".kh-to").fill("18:00");
  await page.check("#kevin-hours-on");
  await page.click("#kevin-hours-save");
  await expect(page.locator("#kevin-hours-err")).toContainText("Monday: the start needs to be before the end");
  expect(statusPosts).toHaveLength(0);
  await mon.locator(".kh-from").fill("18:00");
  await mon.locator(".kh-to").fill("21:00");
  await page.click("#kevin-hours-save");
  await expect(page.locator("body")).toContainText("Hours saved");
  expect(statusPosts[0].hours_enabled).toBe(true);
  expect(statusPosts[0].hours.mon).toEqual({ on: true, from: "18:00", to: "21:00" });
  expect(statusPosts[0].hours.sun.on).toBe(false);
  await expect(page.locator("#kevin-online-note")).toContainText("next online Monday at 6pm");
});
