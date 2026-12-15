// Admin dashboard → Funnel → Customer journeys (Dec 2026, onboarding Phase 3), and Users → Mark as test.
// Each account once (guests who register aren't counted twice), every group's steps with counts and %,
// the 14 free days, platform and source. The worker is faked.
import { test, expect } from "./fixtures.mjs";

const WORKER = "https://damp-bread-e0f9.kevin-woodley.workers.dev";
const step = (key, label, count, of, from, previous) => ({ key, label, count, of_accounts: of, from_previous: from, previous });
const group = (key, label, accounts, counts, paying_now, free) => ({
  key, label, accounts, paying_now,
  steps: [
    step("started", "Started a first estimate", counts[0], accounts ? Math.round(counts[0] / accounts * 1000) / 10 : null, null, "accounts"),
    step("completed", "Completed a genuine estimate", counts[1], accounts ? Math.round(counts[1] / accounts * 1000) / 10 : null, null, ""),
    step("sent", "Sent an estimate", counts[2], accounts ? Math.round(counts[2] / accounts * 1000) / 10 : null, null, ""),
    step("returning", "Came back on a later day", counts[3], accounts ? Math.round(counts[3] / accounts * 1000) / 10 : null, null, ""),
    step("store_trial", "Started the store trial", counts[4], accounts ? Math.round(counts[4] / accounts * 1000) / 10 : null, null, ""),
    step("paid", "Paid subscription", counts[5], accounts ? Math.round(counts[5] / accounts * 1000) / 10 : null, null, "")
  ],
  free_period: free || { ended: 0, still_free: accounts, ended_with_store_trial: 0, ended_without: 0, conversion: null }
});
const JOURNEYS = {
  accounts: { total: 28, guests: 17, direct: 10, upgraded: 1, started_as_guest: 18, guest_to_registered: 5.6 },
  groups: [
    group("all", "Everyone", 28, [10, 8, 4, 3, 2, 1], 1, { ended: 12, still_free: 16, ended_with_store_trial: 2, ended_without: 10, conversion: 16.7 }),
    group("started_as_guest", "Started as a guest (no sign-up)", 18, [4, 4, 3, 1, 1, 0], 0),
    group("direct", "Registered straight away", 10, [6, 4, 1, 2, 1, 1], 1),
    group("upgraded", "Guest, then registered", 1, [1, 1, 0, 1, 1, 0], 0),
    group("guest", "Still a guest", 17, [3, 3, 3, 0, 0, 0], 0)
  ],
  platforms: [group("android", "Android", 9, [5, 4, 3, 2, 1, 1], 1), group("unknown", "Not known", 19, [5, 4, 1, 1, 1, 0], 0)],
  sources: [group("google-play / organic", "google-play / <i>organic</i>", 6, [4, 3, 2, 1, 1, 1], 1), group("unknown", "Not known", 22, [6, 5, 2, 2, 1, 0], 0)],
  known: { platform: 9, source: 6 }
};
const DATA = {
  days: 30, since: "2026-11-15T00:00:00Z",
  steps: [
    { key: "visits", label: "Website visits (incl. demo)", count: 500 },
    { key: "store_clicks", label: "App Store / Google Play taps", count: 20, from_previous: 4, from_previous_label: "Website visits (incl. demo)" },
    { key: "accounts", label: "Accounts created", count: 28, from_previous: 5.6, from_previous_label: "Website visits (incl. demo)" },
    { key: "first_estimate", label: "Made a genuine estimate", count: 8, from_previous: 28.6, from_previous_label: "Accounts created" },
    { key: "first_estimate_sent", label: "Sent an estimate to a customer", count: 4, from_previous: 50, from_previous_label: "Made a genuine estimate" },
    { key: "trial_or_paid", label: "Started a store trial or subscription", count: 2, from_previous: 50, from_previous_label: "Sent an estimate to a customer" },
    { key: "paying", label: "Paying now", count: 1, from_previous: 50, from_previous_label: "Started a store trial or subscription" }
  ],
  subscriptions: { trial_or_paid: 2, in_trial: 0, paying: 1, lapsed: 1, trial_to_paid: 50 },
  rates: { visit_to_account: 5.6, account_to_estimate: 28.6, estimate_to_sent: 50, account_to_paying: 3.6 },
  sources: [],
  journeys: JOURNEYS
};

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem("tileiq_admin_session", "test-session"));
});
async function nav(page, id) {
  const menu = page.locator(".mobile-menu-btn");
  if (await menu.isVisible()) await menu.click();
  await page.locator(id).click();
}

test("Customer journeys: each account once, groups with counts and %, free days, platform and source", async ({ page }) => {
  await page.route(url => url.href.startsWith(WORKER), route => {
    const u = new URL(route.request().url());
    if (u.pathname === "/api/admin/funnel") return route.fulfill({ json: DATA });
    return route.fulfill({ json: [] });
  });
  await page.goto("/admin/");
  await nav(page, "#nav-funnel");
  const box = page.locator("#fn-journeys");
  await expect(box).toBeVisible();
  await expect(page.locator("#fn-accounts")).toContainText("28");
  await expect(page.locator("#fn-upgrade-rate")).toHaveText("5.6%");
  await expect(page.locator("#fn-accounts")).toContainText("1 of 18 guests");
  // every group with accounts gets a column; every step a row
  await expect(page.locator("#fn-groups th[data-group]")).toHaveCount(5);
  await expect(page.locator('#fn-groups th[data-group="direct"]')).toContainText("10 accounts");
  await expect(page.locator("#fn-groups tr[data-step]")).toHaveCount(7);
  await expect(page.locator('#fn-groups tr[data-step="sent"]')).toContainText("4 (14.3%)");
  await expect(page.locator('#fn-groups tr[data-step="paying_now"]')).toContainText("1");
  await expect(page.locator("#fn-free")).toContainText("12 accounts have reached the end of their 14 free days");
  await expect(page.locator("#fn-free")).toContainText("16 are still in their free days");
  await expect(box).toContainText("Platform is known for 9 of 28");
  await expect(box).toContainText("google-play / <i>organic</i>");             // shown as text, not run as HTML
  await expect(box.locator("i")).toHaveCount(0);
});

test("a group with no accounts isn't shown as a column", async ({ page }) => {
  const d = JSON.parse(JSON.stringify(DATA));
  d.journeys.groups.find(g => g.key === "upgraded").accounts = 0;
  await page.route(url => url.href.startsWith(WORKER), route =>
    new URL(route.request().url()).pathname === "/api/admin/funnel" ? route.fulfill({ json: d }) : route.fulfill({ json: [] }));
  await page.goto("/admin/");
  await nav(page, "#nav-funnel");
  await expect(page.locator("#fn-groups th[data-group]")).toHaveCount(4);
  await expect(page.locator('#fn-groups th[data-group="upgraded"]')).toHaveCount(0);
});

test("Users → Mark as test: asks first, sends it, and shows it can be undone; yours can't be unmarked", async ({ page }) => {
  const posts = [];
  let marked = [{ user_id: "kevin-id", note: "Kevin (tiler account)", removable: false }];
  await page.route(url => url.href.startsWith(WORKER), async route => {
    const req = route.request(), u = new URL(req.url());
    if (u.pathname === "/api/admin/users") return route.fulfill({ json: [
      { id: "kevin-id", email: "kevin@example.com", name: "Kevin", created_at: "2026-06-01T00:00:00Z" },
      { id: "tester-id", email: "tester@example.com", name: "Tester", created_at: "2026-12-01T00:00:00Z" }] });
    if (u.pathname === "/api/admin/funnel/test-accounts" && req.method() === "POST") {
      const b = req.postDataJSON(); posts.push({ ...b, session: req.headers()["x-admin-session"] });
      marked = b.test ? [...marked, { user_id: b.user_id, note: "Test account (marked in admin)", removable: true }] : marked.filter(m => m.user_id !== b.user_id);
      return route.fulfill({ json: { ok: true } });
    }
    if (u.pathname === "/api/admin/funnel/test-accounts") return route.fulfill({ json: { accounts: marked } });
    return route.fulfill({ json: [] });
  });
  await page.goto("/admin/");
  await nav(page, "#nav-users");
  const kevinRow = page.locator(".user-item", { hasText: "kevin@example.com" });
  const testerRow = page.locator(".user-item", { hasText: "tester@example.com" });
  await expect(kevinRow).toContainText("Left out of figures");
  await expect(kevinRow.locator(".btn-test")).toHaveCount(0);
  page.once("dialog", d => d.dismiss());                                     // cancelled: nothing sent
  await testerRow.locator(".btn-test").click();
  expect(posts).toEqual([]);
  page.once("dialog", d => d.accept());
  await testerRow.locator(".btn-test").click();
  await expect(testerRow.locator(".btn-test")).toHaveText("Test ✓ (undo)");
  expect(posts).toEqual([{ user_id: "tester-id", test: true, session: "test-session" }]);
  await testerRow.locator(".btn-test").click();                              // undo: no question
  await expect(testerRow.locator(".btn-test")).toHaveText("Mark as test");
  expect(posts.at(-1)).toEqual({ user_id: "tester-id", test: false, session: "test-session" });
});
