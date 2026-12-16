import { test, expect } from "./fixtures.mjs";

// "Talk to Kevin" in the website chat (Phase 5): a visitor leaves an email and a message for Kevin's
// support inbox, sent with the chat's Turnstile session; the chat itself goes only when ticked.
// The worker and Turnstile are faked.
const WORKER = /damp-bread-e0f9\.kevin-woodley\.workers\.dev\/api\/assistant\//;
async function fake(page, { handover = () => ({ json: { ok: true } }) } = {}) {
  const calls = { session: 0, handover: [] };
  await page.route(WORKER, async route => {
    const url = route.request().url();
    if (url.endsWith("/status")) return route.fulfill({ json: { enabled: true, kb: "test", siteKey: "0x-test" } });
    if (url.endsWith("/session")) { calls.session++; return route.fulfill({ json: { token: "AAAAAAAAAAAAAAAA.9999999999999.sig", expires: Date.now() + 7200000 } }); }
    if (url.endsWith("/chat")) return route.fulfill({ json: { text: "TileIQ is free for 14 days." } });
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
  await expect(page.locator(".tq-chat-log")).toContainText("Kevin will reply to sam@example.com by email");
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
