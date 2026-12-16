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
  await page.addInitScript(() => sessionStorage.setItem("tileiq_admin_session", "test-session"));
});
async function open(page, { reply = { ok: true, emailed: true }, replyStatus = 200 } = {}) {
  const posts = [];
  await page.route(url => url.href.startsWith(WORKER), route => {
    const req = route.request(), u = new URL(req.url());
    if (u.pathname === "/api/admin/conversations") return route.fulfill({ json: CONVS });
    if (u.pathname === "/api/admin/conversation") return route.fulfill({ json: THREAD });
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
  await expect(page.locator("#send-btn")).toHaveText("Email reply");
  await expect(page.locator(".thread-input")).toContainText("emailed to sam@example.com");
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
