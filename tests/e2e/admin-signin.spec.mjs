// Admin sign-in (Dec 2026): password and authenticator code go to the server together, which returns a
// session token. Only the token is kept, in sessionStorage; the old saved password is removed. An
// ended session sends you back to sign-in; signing out ends the session on the server. Worker faked.
import { test, expect } from "./fixtures.mjs";

const WORKER = "https://damp-bread-e0f9.kevin-woodley.workers.dev";
const TOKEN = "s".repeat(43);

async function fakeWorker(page, { loginOk = true, sessionLive = true, calls = [] } = {}) {
  let live = sessionLive;
  await page.route(url => url.href.startsWith(WORKER), route => {
    const req = route.request(), u = new URL(req.url());
    const call = { method: req.method(), path: u.pathname, session: req.headers()["x-admin-session"] || null,
      password: req.headers()["x-admin-secret"] || null, body: req.method() === "POST" ? req.postDataJSON() : null };
    calls.push(call);
    if (u.pathname === "/api/admin/session" && req.method() === "POST") {
      if (!loginOk) return route.fulfill({ status: 401, json: { error: "Password or code incorrect." } });
      live = true;
      return route.fulfill({ json: { ok: true, token: TOKEN, expires_at: "2026-12-15T08:00:00Z", idle_minutes: 30 } });
    }
    if (u.pathname === "/api/admin/session" && req.method() === "DELETE") { live = false; return route.fulfill({ json: { ok: true } }); }
    if (u.pathname === "/api/admin/session/revoke-all") { live = false; return route.fulfill({ json: { ok: true, ended: 2 } }); }
    if (!live || call.session !== TOKEN) return route.fulfill({ status: 401, json: { error: "Unauthorized" } });
    if (u.pathname === "/api/admin/session") return route.fulfill({ json: { ok: true, session: { id: "x" } } });
    if (u.pathname === "/api/admin/security") return route.fulfill({ json: { days: 30, counts: { "login:ok": 3, "refused:legacy_password": 1 },
      live_sessions: [{ client: "web", created_at: "2026-12-14T20:00:00Z", last_seen_at: "2026-12-14T20:10:00Z", ip: "203.0.113.9", country: "GB", user_agent: "<img src=x onerror=alert(1)>" }],
      recent: [{ at: "2026-12-14T20:00:00Z", event: "refused", outcome: "legacy_password", path: "/api/admin/users", ip: "198.51.100.7", country: "US", user_agent: "curl" }] } });
    return route.fulfill({ json: [] });
  });
  return { kill: () => { live = false; } };
}

async function openSidebar(page) {
  const menu = page.locator(".mobile-menu-btn");
  if (await menu.isVisible()) await menu.click();
}

test("signs in with password and code together; keeps only a token, in sessionStorage", async ({ page }) => {
  await page.addInitScript(() => {          // a browser that used the old sign-in
    if (!sessionStorage.getItem("seeded")) {
      localStorage.setItem("tileiq_admin_secret", "old-password");
      localStorage.setItem("tileiq_totp_verified", String(Date.now()));
      sessionStorage.setItem("seeded", "1");
    }
  });
  const calls = [];
  await fakeWorker(page, { sessionLive: false, calls });
  await page.goto("/admin/");
  await expect(page.locator("#login-screen")).toBeVisible();
  await expect(page.locator("#password-input")).toBeVisible();
  await expect(page.locator("#totp-input")).toBeVisible();
  // the old saved password is gone, and nothing was sent with it
  expect(await page.evaluate(() => localStorage.getItem("tileiq_admin_secret"))).toBeNull();
  expect(await page.evaluate(() => localStorage.getItem("tileiq_totp_verified"))).toBeNull();
  expect(calls.some(c => c.password)).toBe(false);

  await page.fill("#password-input", "the-password");
  await page.fill("#totp-input", "123456");
  await page.locator(".login-box button").click();
  await expect(page.locator("#login-screen")).toBeHidden();

  const login = calls.find(c => c.path === "/api/admin/session" && c.method === "POST");
  expect(login.body).toEqual({ client: "web", password: "the-password", code: "123456" });
  expect(await page.evaluate(() => sessionStorage.getItem("tileiq_admin_session"))).toBe("s".repeat(43));
  const stored = await page.evaluate(() => JSON.stringify({ ...localStorage }));
  expect(stored).not.toContain("the-password");
  // every admin call after that carries the session, never a password
  const after = calls.filter(c => c.path.startsWith("/api/admin/") && c.path !== "/api/admin/session");
  expect(after.length).toBeGreaterThan(0);
  expect(after.every(c => c.session === "s".repeat(43) && !c.password)).toBe(true);
});

test("a wrong password or code shows one message and keeps you signed out", async ({ page }) => {
  await fakeWorker(page, { loginOk: false, sessionLive: false });
  await page.goto("/admin/");
  await page.fill("#password-input", "nope");
  await page.fill("#totp-input", "000000");
  await page.locator(".login-box button").click();
  await expect(page.locator("#login-error")).toHaveText("Password or code incorrect.");
  await expect(page.locator("#login-screen")).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.getItem("tileiq_admin_session"))).toBeNull();
});

test("the code must be 6 digits before anything is sent", async ({ page }) => {
  const calls = [];
  await fakeWorker(page, { sessionLive: false, calls });
  await page.goto("/admin/");
  await page.fill("#password-input", "pw");
  await page.fill("#totp-input", "12");
  await page.locator(".login-box button").click();
  await expect(page.locator("#login-error")).toHaveText("Enter the 6-digit code");
  expect(calls.filter(c => c.path === "/api/admin/session" && c.method === "POST")).toHaveLength(0);
});

test("an ended session sends you back to sign-in", async ({ page }) => {
  await page.addInitScript(t => sessionStorage.setItem("tileiq_admin_session", t), TOKEN);
  const w = await fakeWorker(page);
  await page.goto("/admin/");
  await expect(page.locator("#login-screen")).toBeHidden();
  w.kill();                                  // server ends it (idle, 8 hours, or signed out elsewhere)
  await openSidebar(page);
  await page.locator("#nav-users").click();
  await expect(page.locator("#login-screen")).toBeVisible();
  await expect(page.locator("#login-error")).toHaveText("Your session has ended. Sign in again.");
  expect(await page.evaluate(() => sessionStorage.getItem("tileiq_admin_session"))).toBeNull();
});

test("a stored token that's no longer live goes straight to sign-in", async ({ page }) => {
  await page.addInitScript(t => sessionStorage.setItem("tileiq_admin_session", t), TOKEN);
  await fakeWorker(page, { sessionLive: false });
  await page.goto("/admin/");
  await expect(page.locator("#login-screen")).toBeVisible();
});

test("signing out ends the session on the server", async ({ page }) => {
  await page.addInitScript(t => { if (!sessionStorage.getItem("done")) { sessionStorage.setItem("tileiq_admin_session", t); sessionStorage.setItem("done", "1"); } }, TOKEN);
  const calls = [];
  await fakeWorker(page, { calls });
  await page.goto("/admin/");
  await expect(page.locator("#login-screen")).toBeHidden();
  await openSidebar(page);
  await Promise.all([page.waitForEvent("load"), page.locator(".logout-btn").click()]);   // sign-out reloads the page
  await expect(page.locator("#login-screen")).toBeVisible();
  const del = calls.find(c => c.path === "/api/admin/session" && c.method === "DELETE");
  expect(del.session).toBe(TOKEN);
  expect(await page.evaluate(() => sessionStorage.getItem("tileiq_admin_session"))).toBeNull();
});

test("Security page: sign-ins and refusals shown as text; sign out everywhere asks first", async ({ page }) => {
  await page.addInitScript(t => sessionStorage.setItem("tileiq_admin_session", t), TOKEN);
  const calls = [];
  await fakeWorker(page, { calls });
  let alerted = false;
  page.on("dialog", d => { if (d.type() === "alert") alerted = true; d.accept(); });
  await page.goto("/admin/");
  await openSidebar(page);
  await page.locator("#nav-security").click();
  await expect(page.locator("#security-body")).toContainText("Old password-only access");
  await expect(page.locator("#security-body")).toContainText("198.51.100.7");
  await expect(page.locator("#security-body")).toContainText("<img src=x");   // shown as text
  expect(alerted).toBe(false);
  await page.locator("button", { hasText: "Sign out everywhere" }).click();
  await expect(page.locator("#login-screen")).toBeVisible();
  await expect(page.locator("#login-error")).toHaveText("Signed out everywhere.");
  expect(calls.some(c => c.path === "/api/admin/session/revoke-all" && c.session === TOKEN)).toBe(true);
});
