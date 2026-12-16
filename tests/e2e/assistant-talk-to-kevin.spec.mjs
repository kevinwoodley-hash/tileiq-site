import { test, expect } from "./fixtures.mjs";

// "Talk to Kevin" in the website chat (Phase 5): a visitor leaves an email and a message for Kevin's
// support inbox, sent with the chat's Turnstile session; the chat itself goes only when ticked.
// The worker and Turnstile are faked.
const WORKER = /damp-bread-e0f9\.kevin-woodley\.workers\.dev\/api\/assistant\//;
async function fake(page, { handover = () => ({ json: { ok: true } }), online = false, thread = null, next = null } = {}) {
  const calls = { session: 0, handover: [], sends: [], polls: 0 };
  await page.route(/damp-bread-e0f9\.kevin-woodley\.workers\.dev\/api\/support\/status/, r => r.fulfill({ json: next ? { online, next } : { online } }));
  await page.route(WORKER, async route => {
    const url = route.request().url();
    if (url.endsWith("/status")) return route.fulfill({ json: { enabled: true, kb: "test", siteKey: "0x-test" } });
    if (url.endsWith("/session")) { calls.session++; return route.fulfill({ json: { token: "AAAAAAAAAAAAAAAA.9999999999999.sig", expires: Date.now() + 7200000 } }); }
    if (url.endsWith("/chat")) return route.fulfill({ json: { text: "TileIQ is free for 14 days." } });
    if (url.includes("/handover/thread")) { calls.polls++; return route.fulfill(thread ? thread(calls) : { json: { online, messages: [] } }); }
    if (url.endsWith("/handover/send")) { calls.sends.push(JSON.parse(route.request().postData())); return route.fulfill({ json: { ok: true } }); }
    if (url.endsWith("/handover")) {
      calls.handover.push({ body: JSON.parse(route.request().postData()), visitor: route.request().headers()["x-assistant-visitor"] });
      return route.fulfill(handover());
    }
    return route.fulfill({ status: 404, json: {} });
  });
  await page.route(/challenges\.cloudflare\.com\/turnstile/, route => route.fulfill({ contentType: "text/javascript",
    body: "window.turnstile={render:function(el,o){setTimeout(function(){o.callback('ts-token')},10);return 'w1'},reset:function(){}};" }));
  return calls;
}
async function openChat(page) {
  await page.goto("/pricing.html");
  await page.locator(".tq-chat-launcher").click();
  await expect(page.locator(".tq-chat")).toBeVisible();
}

test("a visitor can message Kevin without asking anything first; email is checked", async ({ page }) => {
  const calls = await fake(page);
  await openChat(page);
  await page.locator('[data-act="kevin"]').click();
  const form = page.locator(".tq-kevin-form");
  await expect(form).toBeVisible();
  await expect(form.locator('input[name="include"]')).toHaveCount(0);       // no chat to include yet
  await form.locator('textarea[name="message"]').fill("Do you do training?");
  await form.locator('input[name="email"]').fill("not-an-email");
  await form.locator('button[type="submit"]').click();
  await expect(form.locator(".tq-kevin-err")).toHaveText("Please give an email address so Kevin can reply.");
  expect(calls.handover).toHaveLength(0);
  await form.locator('input[name="email"]').fill("sam@example.com");
  await form.locator('input[name="name"]').fill("Sam");
  await form.locator('button[type="submit"]').click();
  await expect(page.locator(".tq-chat-log")).toContainText("Kevin will reply to sam@example.com by email");   // an older worker: no live thread
  expect(calls.handover[0].visitor).toBe("AAAAAAAAAAAAAAAA.9999999999999.sig");
  expect(calls.handover[0].body).toEqual({ email: "sam@example.com", name: "Sam", message: "Do you do training?", page: "/pricing.html", includeTranscript: false });
});

test("after a chat, the conversation goes with the message only when ticked", async ({ page }) => {
  const calls = await fake(page);
  await openChat(page);
  await page.fill("#tq-q", "How long is it free?");
  await page.keyboard.press("Enter");
  await expect(page.locator(".tq-chat-log")).toContainText("free for 14 days");
  await page.locator('[data-act="kevin"]').click();
  const form = page.locator(".tq-kevin-form");
  await form.locator('input[name="email"]').fill("sam@example.com");
  await form.locator('textarea[name="message"]').fill("And after that?");
  await form.locator('input[name="include"]').check();
  await form.locator('button[type="submit"]').click();
  await expect.poll(() => calls.handover.length).toBe(1);
  expect(calls.handover[0].body.includeTranscript).toBe(true);
  expect(calls.handover[0].body.transcript.map(m => m.role)).toEqual(["user", "assistant"]);
});

test("a refusal from the worker is shown in the form", async ({ page }) => {
  await fake(page, { handover: () => ({ status: 429, json: { error: "Thanks, Kevin has your messages." } }) });
  await openChat(page);
  await page.locator('[data-act="kevin"]').click();
  const form = page.locator(".tq-kevin-form");
  await form.locator('input[name="email"]').fill("sam@example.com");
  await form.locator('textarea[name="message"]').fill("Hi");
  await form.locator('button[type="submit"]').click();
  await expect(form.locator(".tq-kevin-err")).toHaveText("Thanks, Kevin has your messages.");
});

const TOKEN = "11111111-2222-4333-8444-555555555555.9999999999999.sigsigsigsigsigsigsigsig";
async function sendFirst(page, msg = "Hi Kevin") {
  await page.locator('[data-act="kevin"]').click();
  const form = page.locator(".tq-kevin-form");
  await form.locator('input[name="email"]').fill("sam@example.com");
  await form.locator('textarea[name="message"]').fill(msg);
  await form.locator('button[type="submit"]').click();
  await expect(page.locator("#tq-kevin-thread")).toBeVisible();
}

test("live: Kevin's reply appears in the chat by itself, and the visitor can answer", async ({ page }) => {
  let replied = false;
  const calls = await fake(page, {
    handover: () => ({ json: { ok: true, thread: TOKEN } }),
    online: true,
    thread: c => ({ json: { online: true, messages: [{ id: "1", from: "you", body: "Hi Kevin" }, ...(c.polls > 1 ? [{ id: "2", from: "kevin", body: "Hi Sam, <b>yes</b>!" }] : [])] } })
  });
  await openChat(page);
  await expect(page.locator(".tq-kevin-line span")).toContainText("Kevin is online now");
  await sendFirst(page);
  await expect(page.locator("#tq-kevin-thread")).toContainText("Kevin is online");
  await expect(page.locator("#tq-kevin-thread .tq-km-kevin")).toHaveText("Kevin Hi Sam, <b>yes</b>!", { timeout: 12000 });
  await page.fill("#tq-kevin-input", "Great, thanks");
  await page.locator(".tq-kevin-reply button").click();
  await expect.poll(() => calls.sends.length).toBe(1);
  expect(calls.sends[0]).toEqual({ t: TOKEN, message: "Great, thanks" });
  await expect(page.locator("#tq-kevin-thread .tq-km-you").last()).toHaveText("You Great, thanks");
});

test("live: the chat with Kevin survives New chat, and Talk to Kevin goes back to it", async ({ page }) => {
  await fake(page, { handover: () => ({ json: { ok: true, thread: TOKEN } }) });
  await openChat(page);
  await sendFirst(page);
  await page.locator('[data-act="restart"]').click();
  await expect(page.locator("#tq-kevin-thread")).toBeVisible();
  await page.locator('[data-act="kevin"]').click();
  await expect(page.locator(".tq-kevin-form")).toHaveCount(0);
  await expect(page.locator("#tq-kevin-input")).toBeFocused();
});

test("live: a reply while minimised puts a dot on the button; closing with × ends the Kevin chat too", async ({ page }) => {
  const calls = await fake(page, { handover: () => ({ json: { ok: true, thread: TOKEN } }),
    thread: c => ({ json: { online: false, messages: [{ id: "1", from: "you", body: "Hi" }, ...(c.polls > 1 ? [{ id: "2", from: "kevin", body: "Hello" }] : [])] } }) });
  await openChat(page);
  await sendFirst(page);
  await expect(page.locator("#tq-kevin-thread")).toContainText("emailed to sam@example.com");
  await page.locator('[data-act="min"]').click();
  await expect(page.locator(".tq-chat-launcher.tq-has-reply")).toBeVisible({ timeout: 12000 });
  await page.locator(".tq-chat-launcher").click();
  await expect(page.locator(".tq-chat-launcher.tq-has-reply")).toHaveCount(0);
  await expect(page.locator("#tq-kevin-thread .tq-km-kevin")).toHaveText("Kevin Hello");
  await page.locator('[data-act="close"]').click();
  const n = calls.polls;
  await page.waitForTimeout(5000);
  expect(calls.polls).toBe(n);
  await page.locator(".tq-chat-launcher").click();
  await expect(page.locator("#tq-kevin-thread")).toHaveCount(0);
});

test("live: an ended chat says replies go by email and stops checking", async ({ page }) => {
  const calls = await fake(page, { handover: () => ({ json: { ok: true, thread: TOKEN } }),
    thread: () => ({ status: 401, json: { error: "This chat has ended.", ended: true } }) });
  await openChat(page);
  await sendFirst(page);
  await expect(page.locator("#tq-kevin-thread")).toContainText("This chat has ended", { timeout: 8000 });
  await expect(page.locator("#tq-kevin-input")).toHaveCount(0);
  const n = calls.polls;
  await page.waitForTimeout(5000);
  expect(calls.polls).toBe(n);
});

test("outside Kevin's hours the chat says when he's next online", async ({ page }) => {
  await fake(page, { next: "tomorrow at 6pm" });
  await openChat(page);
  await expect(page.locator(".tq-kevin-line span")).toHaveText("Kevin is next online tomorrow at 6pm. Leave a message any time.");
  await page.locator('[data-act="kevin"]').click();
  await expect(page.locator(".tq-kevin-form")).toContainText("He's next online tomorrow at 6pm.");
});
