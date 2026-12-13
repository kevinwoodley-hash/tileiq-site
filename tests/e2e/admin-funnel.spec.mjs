// Admin dashboard → Funnel page: each step from website visit to paying, conversion rates, the biggest
// drop, sources and the cost per result from ad spend typed in. The worker is faked.
import { test, expect } from "./fixtures.mjs";

const WORKER = "https://damp-bread-e0f9.kevin-woodley.workers.dev";
const DATA = {
  days: 30, since: "2026-11-13T00:00:00Z",
  steps: [
    { key: "visits", label: "Website visits (incl. demo)", count: 500 },
    { key: "store_clicks", label: "App Store / Google Play taps", count: 20, from_previous: 4, from_previous_label: "Website visits (incl. demo)" },
    { key: "accounts", label: "Accounts created", count: 40, from_previous: 8, from_previous_label: "Website visits (incl. demo)" },
    { key: "first_estimate", label: "Made a genuine estimate", count: 20, from_previous: 50, from_previous_label: "Accounts created" },
    { key: "first_estimate_sent", label: "Sent an estimate to a customer", count: 5, from_previous: 25, from_previous_label: "Made a genuine estimate" },
    { key: "trial_or_paid", label: "Started a store trial or subscription", count: 4, from_previous: 80, from_previous_label: "Sent an estimate to a customer" },
    { key: "paying", label: "Paying now", count: 2, from_previous: 50, from_previous_label: "Started a store trial or subscription" }
  ],
  subscriptions: { trial_or_paid: 4, in_trial: 1, paying: 2, lapsed: 1, trial_to_paid: 50 },
  rates: { visit_to_account: 8, account_to_estimate: 50, estimate_to_sent: 25, account_to_paying: 5 },
  sources: [{ key: "google / organic", visits: 300, store_clicks: 12, tap_rate: 4 }, { key: "facebook / <b>social</b>", visits: 100, store_clicks: 3, tap_rate: 3 }]
};

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("tileiq_admin_secret", "test-pw");
    localStorage.setItem("tileiq_totp_verified", String(Date.now()));
  });
});

async function openFunnel(page, calls = []) {
  await page.route(url => url.href.startsWith(WORKER), route => {
    const u = new URL(route.request().url());
    if (u.pathname === "/api/admin/funnel") { calls.push(u.search); return route.fulfill({ json: DATA }); }
    return route.fulfill({ json: [] });
  });
  await page.goto("/admin/");
  const menu = page.locator(".mobile-menu-btn");
  if (await menu.isVisible()) await menu.click();
  await page.locator("#nav-funnel").click();
  await expect(page.locator("#page-funnel")).toBeVisible();
}

test("shows every step with its conversion, and the biggest drop", async ({ page }) => {
  const calls = [];
  await openFunnel(page, calls);
  const steps = page.locator("#fn-steps .fn-step");
  await expect(steps).toHaveCount(7);
  await expect(page.locator('.fn-step[data-key="accounts"]')).toContainText("8% of website visits");
  await expect(page.locator('.fn-step[data-key="paying"] .fn-count')).toHaveText("2");
  await expect(page.locator("#fn-worst")).toContainText("Sent an estimate to a customer");
  await expect(page.locator("#fn-trial-paid")).toHaveText("50%");
  expect(calls[0]).toBe("?days=30");
  await page.locator("#fn-days").selectOption("90");
  await expect.poll(() => calls.at(-1)).toBe("?days=90");
});

test("source names are shown as text, never run as HTML", async ({ page }) => {
  await openFunnel(page);
  await expect(page.locator("#fn-body")).toContainText("facebook / <b>social</b>");
});

test("ad spend gives the cost per account and per paying subscriber, kept for next time", async ({ page }) => {
  await openFunnel(page);
  await expect(page.locator("#fn-costs")).toContainText("Type in what you spent");
  await page.locator("#fn-spend").fill("60");
  await expect(page.locator("#fn-cpa")).toHaveText("£1.50");
  await expect(page.locator("#fn-cpp")).toHaveText("£30.00");
  await page.reload();
  const menu = page.locator(".mobile-menu-btn");
  if (await menu.isVisible()) await menu.click();
  await page.locator("#nav-funnel").click();
  await expect(page.locator("#fn-spend")).toHaveValue("60");
  await expect(page.locator("#fn-cpp")).toHaveText("£30.00");
});
